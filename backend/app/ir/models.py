"""Ch. 3 retrieval models (Strict Boolean, VSM Cosine, Fuzzy Boolean) and X-Ray explainers."""

from __future__ import annotations

from collections import Counter
import math
import re
from typing import Literal

from pydantic import BaseModel

from backend.app.ir.indexer import DocumentRecord, InvertedIndex
from backend.app.ir.preprocessing import normalize_lexical, preprocess_text
from backend.app.ir.query_parser import (
    ASTNode,
    AndNode,
    NotNode,
    OrNode,
    TermNode,
    parse_query,
)


class MetadataFilters(BaseModel):
    year_min: int | None = None
    year_max: int | None = None
    genres: list[str] = []


class SearchHit(BaseModel):
    doc_id: str
    title: str
    year: int | None = None
    genres: list[str] = []
    snippet: str
    score: float
    angle_deg: float | None = None
    matched_terms: list[str] = []


class ModelSearchResult(BaseModel):
    model: Literal["boolean", "vsm", "fuzzy"]
    ranked: bool
    total_hits: int
    hits: list[SearchHit]


class ExplainNode(BaseModel):
    node_type: Literal["AND", "OR", "NOT", "TERM"]
    label: str
    raw_term: str | None = None
    normalized_term: str | None = None
    value: float
    in_vocab: bool | None = None
    children: list["ExplainNode"] = []


class VsmTermBreakdown(BaseModel):
    term: str
    tf_doc: int
    df: int
    idf: float
    w_doc: float
    w_query: float
    product: float
    contribution_pct: float


class ExplainResponse(BaseModel):
    model: Literal["boolean", "vsm", "fuzzy"]
    doc_id: str
    score: float
    angle_deg: float | None = None
    doc_norm: float | None = None
    query_norm: float | None = None
    vsm_terms: list[VsmTermBreakdown] = []
    ast_tree: ExplainNode | None = None
    warnings: list[str] = []


def filter_doc_ids(index: InvertedIndex, filters: MetadataFilters | None) -> list[str]:
    if filters is None:
        return list(index.doc_order)
    wanted_genres = {g.strip().lower() for g in filters.genres if g.strip()}
    if filters.year_min is None and filters.year_max is None and not wanted_genres:
        return list(index.doc_order)

    out: list[str] = []
    for doc_id in index.doc_order:
        doc = index.docs[doc_id]
        if filters.year_min is not None and (doc.year is None or doc.year < filters.year_min):
            continue
        if filters.year_max is not None and (doc.year is None or doc.year > filters.year_max):
            continue
        if wanted_genres:
            doc_genres = {g.lower() for g in doc.genres}
            if not (doc_genres & wanted_genres):
                continue
        out.append(doc_id)
    return out


def _make_snippet(doc: DocumentRecord, highlight_terms: list[str], max_len: int = 240) -> str:
    text = doc.text
    if len(text) <= max_len:
        return text
    lower_text = normalize_lexical(text)
    pos = -1
    for term in highlight_terms:
        m = re.search(rf"\b{re.escape(term[:4])}", lower_text) if len(term) >= 4 else re.search(rf"\b{re.escape(term)}\b", lower_text)
        if m:
            pos = m.start()
            break
    if pos <= 60:
        return text[:max_len].rstrip() + "..."
    start = max(0, pos - 60)
    end = min(len(text), start + max_len)
    prefix = "..." if start > 0 else ""
    suffix = "..." if end < len(text) else ""
    return prefix + text[start:end].strip() + suffix


def _matched_doc_terms(index: InvertedIndex, doc_id: str, candidate_terms: list[str]) -> list[str]:
    tfs = index.doc_tfs[doc_id]
    return [t for t in candidate_terms if tfs.get(t, 0) > 0]


def _eval_boolean_ast(node: ASTNode, doc_tfs: dict[str, int]) -> bool:
    if isinstance(node, TermNode):
        return doc_tfs.get(node.term, 0) > 0
    if isinstance(node, NotNode):
        return not _eval_boolean_ast(node.child, doc_tfs)
    if isinstance(node, AndNode):
        return _eval_boolean_ast(node.left, doc_tfs) and _eval_boolean_ast(node.right, doc_tfs)
    return _eval_boolean_ast(node.left, doc_tfs) or _eval_boolean_ast(node.right, doc_tfs)


def _eval_fuzzy_ast(node: ASTNode, fuzzy_weights: dict[str, float]) -> float:
    if isinstance(node, TermNode):
        return fuzzy_weights.get(node.term, 0.0)
    if isinstance(node, NotNode):
        return 1.0 - _eval_fuzzy_ast(node.child, fuzzy_weights)
    if isinstance(node, AndNode):
        return min(
            _eval_fuzzy_ast(node.left, fuzzy_weights),
            _eval_fuzzy_ast(node.right, fuzzy_weights),
        )
    return max(
        _eval_fuzzy_ast(node.left, fuzzy_weights),
        _eval_fuzzy_ast(node.right, fuzzy_weights),
    )


def _search_boolean(
    index: InvertedIndex,
    ast: ASTNode | None,
    query_terms: list[str],
    candidate_ids: list[str],
    top_k: int,
) -> ModelSearchResult:
    if ast is None:
        return ModelSearchResult(model="boolean", ranked=False, total_hits=0, hits=[])

    matched_ids = [
        doc_id for doc_id in candidate_ids if _eval_boolean_ast(ast, index.doc_tfs[doc_id])
    ]
    hits = [
        SearchHit(
            doc_id=doc_id,
            title=index.docs[doc_id].title,
            year=index.docs[doc_id].year,
            genres=index.docs[doc_id].genres,
            snippet=_make_snippet(index.docs[doc_id], query_terms),
            score=1.0,
            matched_terms=_matched_doc_terms(index, doc_id, query_terms),
        )
        for doc_id in matched_ids[:top_k]
    ]
    return ModelSearchResult(
        model="boolean",
        ranked=False,
        total_hits=len(matched_ids),
        hits=hits,
    )


def _search_fuzzy(
    index: InvertedIndex,
    ast: ASTNode | None,
    query_terms: list[str],
    candidate_ids: list[str],
    top_k: int,
) -> ModelSearchResult:
    if ast is None:
        return ModelSearchResult(model="fuzzy", ranked=True, total_hits=0, hits=[])

    scored: list[tuple[float, str]] = []
    for doc_id in candidate_ids:
        score = _eval_fuzzy_ast(ast, index.doc_fuzzy_weights[doc_id])
        if score > 0.0:
            scored.append((score, doc_id))

    scored.sort(key=lambda pair: (-pair[0], pair[1]))
    hits = [
        SearchHit(
            doc_id=doc_id,
            title=index.docs[doc_id].title,
            year=index.docs[doc_id].year,
            genres=index.docs[doc_id].genres,
            snippet=_make_snippet(index.docs[doc_id], query_terms),
            score=round(score, 6),
            matched_terms=_matched_doc_terms(index, doc_id, query_terms),
        )
        for score, doc_id in scored[:top_k]
    ]
    return ModelSearchResult(
        model="fuzzy",
        ranked=True,
        total_hits=len(scored),
        hits=hits,
    )


def _vsm_query_weights(
    index: InvertedIndex,
    query: str,
) -> tuple[dict[str, float], float, list[str], list[str]]:
    tokens = [
        t for t in preprocess_text(query, index.config) if t not in index.dropped_high_df_terms
    ]
    tf_q = Counter(tokens)
    warnings: list[str] = []
    q_weights: dict[str, float] = {}
    for term, tf in tf_q.items():
        entry = index.terms.get(term)
        if entry is not None:
            q_weights[term] = tf * entry.idf

    q_norm = math.sqrt(sum(w * w for w in q_weights.values()))
    if q_norm == 0.0:
        warnings.append(
            "VSM query norm is 0.0 (all terms have idf=0, are stopwords, or are out-of-vocabulary)."
        )
    return q_weights, q_norm, list(tf_q.keys()), warnings


def _search_vsm(
    index: InvertedIndex,
    query: str,
    candidate_ids: list[str],
    top_k: int,
) -> tuple[ModelSearchResult, list[str]]:
    q_weights, q_norm, q_terms, warnings = _vsm_query_weights(index, query)
    if q_norm == 0.0:
        return ModelSearchResult(model="vsm", ranked=True, total_hits=0, hits=[]), warnings

    candidate_set = set(candidate_ids)
    dot_products: dict[str, float] = {}
    for term, w_q in q_weights.items():
        if w_q == 0.0:
            continue
        entry = index.terms.get(term)
        if entry is None:
            continue
        for posting in entry.postings:
            if posting.doc_id in candidate_set:
                dot_products[posting.doc_id] = dot_products.get(posting.doc_id, 0.0) + (
                    posting.tfidf * w_q
                )

    scored: list[tuple[float, str]] = []
    for doc_id, dot in dot_products.items():
        d_norm = index.doc_norms[doc_id]
        if d_norm > 0.0 and dot > 0.0:
            sim = dot / (d_norm * q_norm)
            scored.append((sim, doc_id))

    scored.sort(key=lambda pair: (-pair[0], pair[1]))
    hits = [
        SearchHit(
            doc_id=doc_id,
            title=index.docs[doc_id].title,
            year=index.docs[doc_id].year,
            genres=index.docs[doc_id].genres,
            snippet=_make_snippet(index.docs[doc_id], q_terms),
            score=round(sim, 6),
            angle_deg=round(math.degrees(math.acos(max(-1.0, min(1.0, sim)))), 2),
            matched_terms=_matched_doc_terms(index, doc_id, q_terms),
        )
        for sim, doc_id in scored[:top_k]
    ]
    return ModelSearchResult(model="vsm", ranked=True, total_hits=len(scored), hits=hits), warnings


def run_search(
    index: InvertedIndex,
    query: str,
    model: Literal["boolean", "vsm", "fuzzy", "all"] = "all",
    implicit_op: Literal["AND", "OR"] = "AND",
    filters: MetadataFilters | None = None,
    top_k: int = 50,
) -> tuple[str, list[str], dict[str, ModelSearchResult]]:
    candidate_ids = filter_doc_ids(index, filters)
    warnings: list[str] = []
    results: dict[str, ModelSearchResult] = {}
    ast_repr = ""

    if model in ("boolean", "fuzzy", "all"):
        parsed = parse_query(
            query,
            index.config,
            implicit_op=implicit_op,
            extra_stopwords=index.dropped_high_df_terms,
        )
        ast_repr = parsed.ast_repr
        warnings.extend(parsed.warnings)
        if model in ("boolean", "all"):
            results["boolean"] = _search_boolean(
                index, parsed.ast, parsed.terms, candidate_ids, top_k
            )
        if model in ("fuzzy", "all"):
            results["fuzzy"] = _search_fuzzy(
                index, parsed.ast, parsed.terms, candidate_ids, top_k
            )

    if model in ("vsm", "all"):
        vsm_res, vsm_warn = _search_vsm(index, query, candidate_ids, top_k)
        results["vsm"] = vsm_res
        for w in vsm_warn:
            if w not in warnings:
                warnings.append(w)
        if not ast_repr:
            ast_repr = " ".join(preprocess_text(query, index.config)) or "<EMPTY>"

    return ast_repr, warnings, results


def _build_explain_tree(
    node: ASTNode,
    index: InvertedIndex,
    doc_id: str,
    fuzzy: bool,
) -> ExplainNode:
    if isinstance(node, TermNode):
        in_vocab = node.term in index.terms
        val = (
            index.doc_fuzzy_weights[doc_id].get(node.term, 0.0)
            if fuzzy
            else (1.0 if index.doc_tfs[doc_id].get(node.term, 0) > 0 else 0.0)
        )
        return ExplainNode(
            node_type="TERM",
            label=f"{node.raw_term} -> {node.term}",
            raw_term=node.raw_term,
            normalized_term=node.term,
            value=round(val, 6),
            in_vocab=in_vocab,
        )

    if isinstance(node, NotNode):
        child = _build_explain_tree(node.child, index, doc_id, fuzzy)
        val = 1.0 - child.value
        return ExplainNode(
            node_type="NOT",
            label="NOT (1 - w)" if fuzzy else "NOT",
            value=round(val, 6),
            children=[child],
        )

    if isinstance(node, AndNode):
        left = _build_explain_tree(node.left, index, doc_id, fuzzy)
        right = _build_explain_tree(node.right, index, doc_id, fuzzy)
        val = min(left.value, right.value)
        return ExplainNode(
            node_type="AND",
            label="AND (min)" if fuzzy else "AND",
            value=round(val, 6),
            children=[left, right],
        )

    left = _build_explain_tree(node.left, index, doc_id, fuzzy)
    right = _build_explain_tree(node.right, index, doc_id, fuzzy)
    val = max(left.value, right.value)
    return ExplainNode(
        node_type="OR",
        label="OR (max)" if fuzzy else "OR",
        value=round(val, 6),
        children=[left, right],
    )


def explain_document(
    index: InvertedIndex,
    query: str,
    doc_id: str,
    model: Literal["boolean", "vsm", "fuzzy"],
    implicit_op: Literal["AND", "OR"] = "AND",
) -> ExplainResponse:
    if doc_id not in index.docs:
        raise ValueError(f"Unknown doc_id '{doc_id}'.")

    if model == "vsm":
        q_weights, q_norm, q_terms, warnings = _vsm_query_weights(index, query)
        d_norm = index.doc_norms[doc_id]
        doc_tfs = index.doc_tfs[doc_id]
        doc_weights = index.doc_weights[doc_id]

        raw_rows: list[tuple[str, int, int, float, float, float, float]] = []
        dot = 0.0
        for term in dict.fromkeys(q_terms):
            entry = index.terms.get(term)
            df = entry.df if entry else 0
            idf = entry.idf if entry else 0.0
            tf_doc = doc_tfs.get(term, 0)
            w_doc = doc_weights.get(term, 0.0)
            w_q = q_weights.get(term, 0.0)
            prod = w_doc * w_q
            dot += prod
            raw_rows.append((term, tf_doc, df, idf, w_doc, w_q, prod))

        sim = (dot / (d_norm * q_norm)) if (d_norm > 0.0 and q_norm > 0.0) else 0.0
        angle = round(math.degrees(math.acos(max(-1.0, min(1.0, sim)))), 2)
        vsm_terms = [
            VsmTermBreakdown(
                term=term,
                tf_doc=tf_doc,
                df=df,
                idf=round(idf, 6),
                w_doc=round(w_doc, 6),
                w_query=round(w_q, 6),
                product=round(prod, 6),
                contribution_pct=round((prod / dot) * 100.0, 2) if dot > 0.0 else 0.0,
            )
            for term, tf_doc, df, idf, w_doc, w_q, prod in raw_rows
        ]
        vsm_terms.sort(key=lambda r: (-r.product, r.term))
        return ExplainResponse(
            model="vsm",
            doc_id=doc_id,
            score=round(sim, 6),
            angle_deg=angle,
            doc_norm=round(d_norm, 6),
            query_norm=round(q_norm, 6),
            vsm_terms=vsm_terms,
            warnings=warnings,
        )

    parsed = parse_query(
        query,
        index.config,
        implicit_op=implicit_op,
        extra_stopwords=index.dropped_high_df_terms,
    )
    if parsed.ast is None:
        return ExplainResponse(
            model=model,
            doc_id=doc_id,
            score=0.0,
            ast_tree=None,
            warnings=parsed.warnings,
        )
    tree = _build_explain_tree(parsed.ast, index, doc_id, fuzzy=(model == "fuzzy"))
    return ExplainResponse(
        model=model,
        doc_id=doc_id,
        score=tree.value,
        ast_tree=tree,
        warnings=parsed.warnings,
    )
