"""Ch. 4 evaluation routes: Cranfield benchmarks, live Pertinence Utilisateur judge, CSV/PNG exports."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response

from backend.app.ir.corpus_store import store
from backend.app.ir.evaluation import (
    compute_eval_from_ranked_docs,
    evaluate_batch_models,
    evaluate_batch_normalizers,
    render_eval_csv,
    render_eval_png,
)
from backend.app.ir.indexer import build_index
from backend.app.ir.models import run_search
from backend.app.ir.query_parser import QueryParseError
from backend.app.schemas import (
    BatchEvalRequest,
    BatchEvalResponse,
    EvalQueryItem,
    ExportEvalRequest,
    SingleEvalAPIResponse,
    SingleEvalRequest,
)

router = APIRouter(prefix="/api/evaluate", tags=["evaluate"])


@router.get("/queries", response_model=list[EvalQueryItem])
def list_eval_queries() -> list[EvalQueryItem]:
    store.ensure_loaded()
    bundle = store.corpora.get("cranfield")
    if bundle is None:
        return []
    items: list[EvalQueryItem] = []
    for q in bundle.queries:
        qid = str(q["query_id"])
        rel = bundle.qrels.get(qid, [])
        if rel:
            items.append(EvalQueryItem(query_id=qid, text=q["text"], relevant_count=len(rel)))
    return items


@router.post("/single", response_model=SingleEvalAPIResponse)
def evaluate_single(req: SingleEvalRequest) -> SingleEvalAPIResponse:
    store.ensure_loaded()

    if req.query_id is not None:
        cran = store.corpora.get("cranfield")
        if cran is None:
            raise HTTPException(status_code=404, detail="Cranfield corpus not loaded.")
        q_row = next((q for q in cran.queries if str(q["query_id"]) == str(req.query_id)), None)
        if q_row is None:
            raise HTTPException(status_code=404, detail=f"Cranfield query '{req.query_id}' not found.")
        query_text = q_row["text"]
        rel_set = set(cran.qrels.get(str(req.query_id), []))
        idx = (
            store.get_active_index()
            if store.active_id == "cranfield"
            else build_index(cran.docs, store.config)
        )
    elif req.query_text is not None:
        query_text = req.query_text
        rel_set = set(req.relevant_doc_ids or [])
        idx = store.get_active_index()
    else:
        raise HTTPException(status_code=400, detail="Provide either query_id or query_text.")

    try:
        _, _, search_res = run_search(
            idx,
            query_text,
            model=req.model,
            implicit_op=req.implicit_op,
            top_k=req.top_k,
        )
    except QueryParseError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    hits = search_res[req.model].hits
    ranked_ids = [h.doc_id for h in hits]
    eval_res = compute_eval_from_ranked_docs(
        ranked_ids,
        rel_set,
        total_relevant_override=req.total_relevant_override,
    )
    return SingleEvalAPIResponse(
        **eval_res.model_dump(),
        query_text=query_text,
        hits=hits,
    )


@router.post("/batch", response_model=BatchEvalResponse)
def evaluate_batch(req: BatchEvalRequest) -> BatchEvalResponse:
    store.ensure_loaded()
    cran = store.corpora.get("cranfield")
    if cran is None:
        raise HTTPException(status_code=404, detail="Cranfield corpus not loaded.")

    cache_key = (
        "cranfield",
        store.config.use_stopwords,
        store.config.max_df_ratio,
        store.config.normalization,
        req.mode,
        req.model,
        req.query_limit,
        req.top_k,
        req.implicit_op,
    )
    cached = store.batch_cache.get(cache_key)
    if cached is not None:
        return BatchEvalResponse(mode=req.mode, series=cached)

    if req.mode == "models":
        idx = (
            store.get_active_index()
            if store.active_id == "cranfield"
            else build_index(cran.docs, store.config)
        )
        series = evaluate_batch_models(
            idx,
            cran.queries,
            cran.qrels,
            top_k=req.top_k,
            query_limit=req.query_limit,
            implicit_op=req.implicit_op,
        )
    else:
        series = evaluate_batch_normalizers(
            cran.docs,
            store.config,
            cran.queries,
            cran.qrels,
            model=req.model,
            top_k=req.top_k,
            query_limit=req.query_limit,
            implicit_op=req.implicit_op,
        )

    store.batch_cache[cache_key] = series
    return BatchEvalResponse(mode=req.mode, series=series)


@router.post("/export/csv")
def export_csv(req: ExportEvalRequest) -> Response:
    csv_text = render_eval_csv(req.single, req.series)
    return Response(
        content=csv_text,
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="cineseek_evaluation.csv"'},
    )


@router.post("/export/png")
def export_png(req: ExportEvalRequest) -> Response:
    png_bytes = render_eval_png(req.title, req.series, raw_curve=req.raw_curve)
    return Response(
        content=png_bytes,
        media_type="image/png",
        headers={"Content-Disposition": 'attachment; filename="cineseek_pr_curve.png"'},
    )
