"""Ch. 3 search and per-document score X-Ray routes."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException

from backend.app.ir.corpus_store import store
from backend.app.ir.models import ExplainResponse, explain_document, run_search
from backend.app.ir.query_parser import QueryParseError
from backend.app.schemas import ExplainRequest, SearchRequest, SearchResponse

router = APIRouter(prefix="/api/search", tags=["search"])


@router.post("", response_model=SearchResponse)
def search(req: SearchRequest) -> SearchResponse:
    idx = store.get_active_index()
    try:
        ast_repr, warnings, results = run_search(
            idx,
            req.query,
            model=req.model,
            implicit_op=req.implicit_op,
            filters=req.filters,
            top_k=req.top_k,
        )
    except QueryParseError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return SearchResponse(ast_repr=ast_repr, warnings=warnings, results_by_model=results)


@router.post("/explain", response_model=ExplainResponse)
def explain(req: ExplainRequest) -> ExplainResponse:
    idx = store.get_active_index()
    try:
        return explain_document(
            idx,
            req.query,
            req.doc_id,
            model=req.model,
            implicit_op=req.implicit_op,
        )
    except (QueryParseError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
