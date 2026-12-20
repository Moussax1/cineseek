"""Ch. 2 indexing rebuild, pipeline trace, inverted index browser, and matrix routes."""

from __future__ import annotations

from collections import Counter

from fastapi import APIRouter, HTTPException, Query

from backend.app.ir.corpus_store import store
from backend.app.ir.indexer import build_matrix
from backend.app.ir.preprocessing import IndexConfig, trace_pipeline
from backend.app.schemas import (
    FacetsResponse,
    IndexStatsResponse,
    MatrixResponse,
    TermDetailResponse,
    TermListItem,
    TermPostingDTO,
    TermsPageResponse,
    TraceRequest,
)

router = APIRouter(prefix="/api/index", tags=["index"])


@router.post("/rebuild", response_model=IndexStatsResponse)
def rebuild_index(config: IndexConfig) -> IndexStatsResponse:
    idx = store.rebuild(config)
    return IndexStatsResponse(
        active_id=store.active_id,
        doc_count=len(idx.docs),
        vocab_size=len(idx.terms),
        build_ms=idx.build_ms,
        config=store.config,
        facets=FacetsResponse(**store.get_facets()),
    )


@router.post("/trace")
def trace_text(req: TraceRequest) -> dict:
    store.ensure_loaded()
    trace = trace_pipeline(req.text, store.config)
    return {
        "config": store.config.model_dump(),
        "raw_text": trace.raw_text,
        "lowercased": trace.lowercased,
        "raw_tokens": trace.raw_tokens,
        "removed_stopwords": trace.removed_stopwords,
        "after_stopwords": trace.after_stopwords,
        "normalized": trace.normalized,
        "tf_map": dict(Counter(trace.normalized)),
    }


@router.get("/terms", response_model=TermsPageResponse)
def list_terms(
    q: str = Query(default=""),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> TermsPageResponse:
    idx = store.get_active_index()
    needle = q.strip().lower()
    all_terms = [
        entry
        for term, entry in idx.terms.items()
        if not needle or needle in term
    ]
    page = all_terms[offset : offset + limit]
    items = [
        TermListItem(
            term=e.term,
            df=e.df,
            idf=round(e.idf, 6),
            postings_preview=[
                TermPostingDTO(
                    doc_id=p.doc_id,
                    tf=p.tf,
                    tfidf=round(p.tfidf, 6),
                    fuzzy_weight=round(p.fuzzy_weight, 6),
                )
                for p in e.postings[:5]
            ],
        )
        for e in page
    ]
    return TermsPageResponse(total_terms=len(all_terms), items=items)


@router.get("/terms/{term}", response_model=TermDetailResponse)
def get_term_detail(term: str) -> TermDetailResponse:
    idx = store.get_active_index()
    entry = idx.terms.get(term.lower())
    if entry is None:
        raise HTTPException(status_code=404, detail=f"Term '{term}' not in inverted index.")
    return TermDetailResponse(
        term=entry.term,
        df=entry.df,
        idf=round(entry.idf, 6),
        postings=[
            TermPostingDTO(
                doc_id=p.doc_id,
                tf=p.tf,
                tfidf=round(p.tfidf, 6),
                fuzzy_weight=round(p.fuzzy_weight, 6),
            )
            for p in entry.postings
        ],
    )


@router.get("/matrix", response_model=MatrixResponse)
def get_document_term_matrix() -> MatrixResponse:
    idx = store.get_active_index()
    try:
        mat = build_matrix(idx)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return MatrixResponse(**mat)
