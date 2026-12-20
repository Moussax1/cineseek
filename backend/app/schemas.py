"""Pydantic schemas for FastAPI endpoints."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

from backend.app.ir.evaluation import BatchSeries, InterpolatedPoint, SingleEvalResponse
from backend.app.ir.models import ExplainNode, MetadataFilters, ModelSearchResult, SearchHit, VsmTermBreakdown
from backend.app.ir.preprocessing import IndexConfig


class CorpusSummary(BaseModel):
    id: str
    name: str
    doc_count: int
    query_count: int
    has_qrels: bool


class FacetsResponse(BaseModel):
    year_min: int | None = None
    year_max: int | None = None
    genres: list[str] = []


class CorporaListResponse(BaseModel):
    active_id: str
    config: IndexConfig
    corpora: list[CorpusSummary]
    facets: FacetsResponse
    doc_count: int
    vocab_size: int
    build_ms: float


class SelectCorpusRequest(BaseModel):
    corpus_id: str
    config: IndexConfig | None = None


class IndexStatsResponse(BaseModel):
    active_id: str
    doc_count: int
    vocab_size: int
    build_ms: float
    config: IndexConfig
    facets: FacetsResponse


class TraceRequest(BaseModel):
    text: str


class TermPostingDTO(BaseModel):
    doc_id: str
    tf: int
    tfidf: float
    fuzzy_weight: float


class TermListItem(BaseModel):
    term: str
    df: int
    idf: float
    postings_preview: list[TermPostingDTO]


class TermsPageResponse(BaseModel):
    total_terms: int
    items: list[TermListItem]


class TermDetailResponse(BaseModel):
    term: str
    df: int
    idf: float
    postings: list[TermPostingDTO]


class MatrixResponse(BaseModel):
    doc_ids: list[str]
    terms: list[str]
    presence: list[list[int]]
    tf: list[list[int]]
    tfidf: list[list[float]]


class SearchRequest(BaseModel):
    query: str
    model: Literal["boolean", "vsm", "fuzzy", "all"] = "all"
    implicit_op: Literal["AND", "OR"] = "AND"
    filters: MetadataFilters | None = None
    top_k: int = Field(default=50, ge=1, le=500)


class SearchResponse(BaseModel):
    ast_repr: str
    warnings: list[str]
    results_by_model: dict[str, ModelSearchResult]


class ExplainRequest(BaseModel):
    query: str
    doc_id: str
    model: Literal["boolean", "vsm", "fuzzy"]
    implicit_op: Literal["AND", "OR"] = "AND"


class EvalQueryItem(BaseModel):
    query_id: str
    text: str
    relevant_count: int


class SingleEvalRequest(BaseModel):
    query_id: str | None = None
    query_text: str | None = None
    model: Literal["boolean", "vsm", "fuzzy"] = "vsm"
    implicit_op: Literal["AND", "OR"] = "AND"
    top_k: int = Field(default=50, ge=1, le=500)
    relevant_doc_ids: list[str] | None = None
    total_relevant_override: int | None = Field(default=None, ge=0)


class SingleEvalAPIResponse(SingleEvalResponse):
    query_text: str
    hits: list[SearchHit] = []


class BatchEvalRequest(BaseModel):
    mode: Literal["models", "normalizers"] = "models"
    model: Literal["vsm", "fuzzy"] = "vsm"
    query_limit: int | None = Field(default=None, ge=1, le=225)
    top_k: int = Field(default=100, ge=1, le=500)
    implicit_op: Literal["AND", "OR"] = "OR"


class BatchEvalResponse(BaseModel):
    mode: Literal["models", "normalizers"]
    series: list[BatchSeries]


class ExportEvalRequest(BaseModel):
    title: str = "CineSeek Precision-Recall Evaluation"
    single: SingleEvalResponse | None = None
    series: list[BatchSeries] = []
    raw_curve: list[InterpolatedPoint] | None = None


class ImdbPreviewRequest(BaseModel):
    url: str


class ImdbAddRequest(BaseModel):
    imdb_id: str
    title: str
    year: int | None = None
    genres: list[str] = []
    text: str


class ImdbAddResponse(IndexStatsResponse):
    doc_id: str
