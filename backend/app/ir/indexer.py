"""Ch. 2 TF-IDF weighting, inverted index, and small-corpus document-term matrix."""

from __future__ import annotations

from collections import Counter, defaultdict
from dataclasses import dataclass
import math
import time

from pydantic import BaseModel

from backend.app.ir.preprocessing import IndexConfig, preprocess_text


class DocumentRecord(BaseModel):
    doc_id: str
    title: str
    text: str
    year: int | None = None
    genres: list[str] = []
    author: str | None = None


@dataclass(slots=True)
class TermPosting:
    doc_id: str
    tf: int
    tfidf: float
    fuzzy_weight: float


@dataclass(slots=True)
class TermEntry:
    term: str
    df: int
    idf: float
    postings: list[TermPosting]


@dataclass
class InvertedIndex:
    config: IndexConfig
    docs: dict[str, DocumentRecord]
    doc_order: list[str]
    terms: dict[str, TermEntry]
    doc_norms: dict[str, float]
    doc_weights: dict[str, dict[str, float]]
    doc_fuzzy_weights: dict[str, dict[str, float]]
    doc_tfs: dict[str, dict[str, int]]
    dropped_high_df_terms: frozenset[str]
    build_ms: float


def build_index(docs: list[DocumentRecord], config: IndexConfig) -> InvertedIndex:
    start = time.perf_counter()
    num_docs = len(docs)
    doc_map = {d.doc_id: d for d in docs}
    doc_order = [d.doc_id for d in docs]

    raw_doc_tfs: dict[str, dict[str, int]] = {}
    df_counts: Counter[str] = Counter()

    for doc in docs:
        tokens = preprocess_text(doc.text, config)
        tf_counter = Counter(tokens)
        raw_doc_tfs[doc.doc_id] = dict(tf_counter)
        for term in tf_counter:
            df_counts[term] += 1

    dropped_high_df: set[str] = set()
    if config.max_df_ratio is not None and num_docs > 0:
        for term, df in df_counts.items():
            if (df / num_docs) > config.max_df_ratio:
                dropped_high_df.add(term)

    kept_terms = sorted(t for t in df_counts if t not in dropped_high_df)
    idf_map: dict[str, float] = {
        term: math.log10(num_docs / df_counts[term]) for term in kept_terms
    }

    doc_tfs: dict[str, dict[str, int]] = {}
    doc_weights: dict[str, dict[str, float]] = {}
    doc_fuzzy_weights: dict[str, dict[str, float]] = {}
    doc_norms: dict[str, float] = {}
    postings_map: dict[str, list[TermPosting]] = defaultdict(list)

    for doc_id in doc_order:
        filtered_tf = {
            t: c for t, c in raw_doc_tfs[doc_id].items() if t not in dropped_high_df
        }
        doc_tfs[doc_id] = filtered_tf

        weights = {t: tf * idf_map[t] for t, tf in filtered_tf.items()}
        doc_weights[doc_id] = weights

        max_w = max(weights.values(), default=0.0)
        if max_w > 0.0:
            fuzzy = {t: w / max_w for t, w in weights.items()}
        else:
            fuzzy = {}
        doc_fuzzy_weights[doc_id] = fuzzy
        doc_norms[doc_id] = math.sqrt(sum(w * w for w in weights.values()))

        for term, tf in filtered_tf.items():
            postings_map[term].append(
                TermPosting(
                    doc_id=doc_id,
                    tf=tf,
                    tfidf=weights[term],
                    fuzzy_weight=fuzzy.get(term, 0.0),
                )
            )

    terms: dict[str, TermEntry] = {}
    for term in kept_terms:
        postings = sorted(postings_map[term], key=lambda p: p.doc_id)
        terms[term] = TermEntry(
            term=term,
            df=df_counts[term],
            idf=idf_map[term],
            postings=postings,
        )

    build_ms = round((time.perf_counter() - start) * 1000.0, 2)
    return InvertedIndex(
        config=config,
        docs=doc_map,
        doc_order=doc_order,
        terms=terms,
        doc_norms=doc_norms,
        doc_weights=doc_weights,
        doc_fuzzy_weights=doc_fuzzy_weights,
        doc_tfs=doc_tfs,
        dropped_high_df_terms=frozenset(dropped_high_df),
        build_ms=build_ms,
    )


def build_matrix(index: InvertedIndex) -> dict:
    if len(index.docs) > 25:
        raise ValueError("Document-term matrix is only available when |C| <= 25.")

    vocab = list(index.terms.keys())
    doc_ids = list(index.doc_order)
    presence: list[list[int]] = []
    tf_mat: list[list[int]] = []
    tfidf_mat: list[list[float]] = []

    for doc_id in doc_ids:
        tfs = index.doc_tfs[doc_id]
        weights = index.doc_weights[doc_id]
        presence.append([1 if tfs.get(t, 0) > 0 else 0 for t in vocab])
        tf_mat.append([tfs.get(t, 0) for t in vocab])
        tfidf_mat.append([round(weights.get(t, 0.0), 6) for t in vocab])

    return {
        "doc_ids": doc_ids,
        "terms": vocab,
        "presence": presence,
        "tf": tf_mat,
        "tfidf": tfidf_mat,
    }
