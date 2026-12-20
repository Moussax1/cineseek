"""Corpus listing, switching, document inspection, and custom .txt upload routes."""

from __future__ import annotations

from fastapi import APIRouter, File, HTTPException, UploadFile

from backend.app.ir.corpus_store import DuplicateFilmError, store
from backend.app.ir.imdb_importer import (
    ImdbFetchError,
    ImdbFilmPreview,
    fetch_imdb_film,
    parse_imdb_id,
)
from backend.app.ir.indexer import DocumentRecord
from backend.app.schemas import (
    CorporaListResponse,
    CorpusSummary,
    FacetsResponse,
    ImdbAddRequest,
    ImdbAddResponse,
    ImdbPreviewRequest,
    IndexStatsResponse,
    SelectCorpusRequest,
)

router = APIRouter(prefix="/api/corpora", tags=["corpora"])


def _build_corpora_list() -> CorporaListResponse:
    idx = store.get_active_index()
    items = [
        CorpusSummary(
            id=cid,
            name=bundle.name,
            doc_count=len(bundle.docs),
            query_count=len(bundle.queries),
            has_qrels=bool(bundle.qrels),
        )
        for cid, bundle in store.corpora.items()
    ]
    return CorporaListResponse(
        active_id=store.active_id,
        config=store.config,
        corpora=items,
        facets=FacetsResponse(**store.get_facets()),
        doc_count=len(idx.docs),
        vocab_size=len(idx.terms),
        build_ms=idx.build_ms,
    )


@router.get("", response_model=CorporaListResponse)
def list_corpora() -> CorporaListResponse:
    return _build_corpora_list()


@router.post("/select", response_model=IndexStatsResponse)
def select_corpus(req: SelectCorpusRequest) -> IndexStatsResponse:
    try:
        idx = store.select_corpus(req.corpus_id, req.config)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return IndexStatsResponse(
        active_id=store.active_id,
        doc_count=len(idx.docs),
        vocab_size=len(idx.terms),
        build_ms=idx.build_ms,
        config=store.config,
        facets=FacetsResponse(**store.get_facets()),
    )


@router.post("/upload", response_model=IndexStatsResponse)
async def upload_custom_corpus(files: list[UploadFile] = File(...)) -> IndexStatsResponse:
    if not files:
        raise HTTPException(status_code=400, detail="Upload at least one .txt file.")

    docs: list[DocumentRecord] = []
    for idx, upload in enumerate(files, start=1):
        raw_bytes = await upload.read()
        try:
            text = raw_bytes.decode("utf-8").strip()
        except UnicodeDecodeError as exc:
            raise HTTPException(
                status_code=400,
                detail=f"File '{upload.filename}' is not valid UTF-8 text.",
            ) from exc
        if not text:
            raise HTTPException(
                status_code=400,
                detail=f"File '{upload.filename}' is empty.",
            )
        title = (upload.filename or f"Document {idx}").rsplit(".", 1)[0]
        docs.append(DocumentRecord(doc_id=f"U{idx:03d}", title=title, text=text))

    built = store.set_custom_corpus(docs)
    return IndexStatsResponse(
        active_id=store.active_id,
        doc_count=len(built.docs),
        vocab_size=len(built.terms),
        build_ms=built.build_ms,
        config=store.config,
        facets=FacetsResponse(**store.get_facets()),
    )


@router.get("/demo-queries")
def get_demo_queries() -> list[dict]:
    store.ensure_loaded()
    return store.demo_queries


@router.post("/imdb/preview", response_model=ImdbFilmPreview)
def preview_imdb_film(req: ImdbPreviewRequest) -> ImdbFilmPreview:
    try:
        return fetch_imdb_film(req.url)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ImdbFetchError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/imdb/add", response_model=ImdbAddResponse)
def add_imdb_film(req: ImdbAddRequest) -> ImdbAddResponse:
    try:
        imdb_id = parse_imdb_id(req.imdb_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    title = req.title.strip()
    text = req.text.strip()
    if not title or not text:
        raise HTTPException(status_code=400, detail="Film title and English plot text are required.")

    doc = DocumentRecord(
        doc_id=imdb_id,
        title=title,
        year=req.year,
        genres=[g.strip() for g in req.genres if g.strip()],
        text=text,
    )
    try:
        idx = store.add_cineseek_film(doc)
    except DuplicateFilmError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    return ImdbAddResponse(
        doc_id=imdb_id,
        active_id=store.active_id,
        doc_count=len(idx.docs),
        vocab_size=len(idx.terms),
        build_ms=idx.build_ms,
        config=store.config,
        facets=FacetsResponse(**store.get_facets()),
    )


@router.get("/doc/{doc_id}")
def get_document(doc_id: str) -> dict:
    idx = store.get_active_index()
    if doc_id not in idx.docs:
        raise HTTPException(status_code=404, detail=f"Document '{doc_id}' not found.")
    doc = idx.docs[doc_id]
    tfs = idx.doc_tfs[doc_id]
    weights = idx.doc_weights[doc_id]
    fuzzy = idx.doc_fuzzy_weights[doc_id]
    terms = sorted(
        (
            {
                "term": term,
                "tf": tf,
                "idf": round(idx.terms[term].idf, 6),
                "tfidf": round(weights.get(term, 0.0), 6),
                "fuzzy_weight": round(fuzzy.get(term, 0.0), 6),
            }
            for term, tf in tfs.items()
        ),
        key=lambda item: (-item["tfidf"], -item["tf"], item["term"]),
    )
    return {
        "doc_id": doc.doc_id,
        "title": doc.title,
        "year": doc.year,
        "genres": doc.genres,
        "author": doc.author,
        "text": doc.text,
        "doc_norm": round(idx.doc_norms[doc_id], 6),
        "terms": terms,
    }
