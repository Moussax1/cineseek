import type {
  BatchEvalResponse,
  CorporaListResponse,
  DemoQueryItem,
  DocumentDetailResponse,
  EvalQueryItem,
  ExplainResponse,
  ImplicitOp,
  ImdbAddResponse,
  ImdbFilmPreview,
  IndexConfig,
  IndexStatsResponse,
  InterpolatedPoint,
  MatrixResponse,
  MetadataFilters,
  RetrievalModel,
  SearchResponse,
  SingleEvalAPIResponse,
  TermDetailResponse,
  TermsPageResponse,
  TraceResponse,
} from "../types/ir";

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const payload = await res.json();
      if (typeof payload?.detail === "string") {
        message = payload.detail;
      }
    } catch {
      // keep fallback message
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  return requestJson<T>(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function downloadBlob(url: string, body: unknown, filename: string): Promise<void> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`Export failed (${res.status})`);
  }
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(objectUrl);
}

export const api = {
  getCorpora: () => requestJson<CorporaListResponse>("/api/corpora"),

  selectCorpus: (corpus_id: string, config?: IndexConfig) =>
    postJson<IndexStatsResponse>("/api/corpora/select", { corpus_id, config }),

  uploadCorpus: async (files: FileList | File[]) => {
    const form = new FormData();
    Array.from(files).forEach((file) => form.append("files", file));
    return requestJson<IndexStatsResponse>("/api/corpora/upload", {
      method: "POST",
      body: form,
    });
  },

  getDemoQueries: () => requestJson<DemoQueryItem[]>("/api/corpora/demo-queries"),

  getDocument: (docId: string) =>
    requestJson<DocumentDetailResponse>(`/api/corpora/doc/${encodeURIComponent(docId)}`),

  rebuildIndex: (config: IndexConfig) =>
    postJson<IndexStatsResponse>("/api/index/rebuild", config),

  tracePipeline: (text: string) => postJson<TraceResponse>("/api/index/trace", { text }),

  listTerms: (q: string, limit = 50, offset = 0) =>
    requestJson<TermsPageResponse>(
      `/api/index/terms?q=${encodeURIComponent(q)}&limit=${limit}&offset=${offset}`
    ),

  getTermDetail: (term: string) =>
    requestJson<TermDetailResponse>(`/api/index/terms/${encodeURIComponent(term)}`),

  getMatrix: () => requestJson<MatrixResponse>("/api/index/matrix"),

  search: (params: {
    query: string;
    model: RetrievalModel | "all";
    implicit_op: ImplicitOp;
    filters?: MetadataFilters;
    top_k?: number;
  }) => postJson<SearchResponse>("/api/search", params),

  explain: (params: {
    query: string;
    doc_id: string;
    model: RetrievalModel;
    implicit_op: ImplicitOp;
  }) => postJson<ExplainResponse>("/api/search/explain", params),

  listEvalQueries: () => requestJson<EvalQueryItem[]>("/api/evaluate/queries"),

  evalSingle: (params: {
    query_id?: string;
    query_text?: string;
    model: RetrievalModel;
    implicit_op: ImplicitOp;
    top_k: number;
    relevant_doc_ids?: string[];
    total_relevant_override?: number;
  }) => postJson<SingleEvalAPIResponse>("/api/evaluate/single", params),

  evalBatch: (params: {
    mode: "models" | "normalizers";
    model?: "vsm" | "fuzzy";
    query_limit?: number | null;
    top_k?: number;
    implicit_op?: ImplicitOp;
  }) => postJson<BatchEvalResponse>("/api/evaluate/batch", params),

  exportCsv: (payload: {
    title: string;
    single?: Omit<SingleEvalAPIResponse, "query_text" | "hits"> | null;
    series: BatchEvalResponse["series"];
  }) => downloadBlob("/api/evaluate/export/csv", payload, "cineseek_evaluation.csv"),

  exportPng: (payload: {
    title: string;
    series: BatchEvalResponse["series"];
    raw_curve?: InterpolatedPoint[] | null;
  }) => downloadBlob("/api/evaluate/export/png", payload, "cineseek_pr_curve.png"),

  previewImdb: (url: string) =>
    postJson<ImdbFilmPreview>("/api/corpora/imdb/preview", { url }),

  addImdbFilm: (payload: {
    imdb_id: string;
    title: string;
    year: number | null;
    genres: string[];
    text: string;
  }) => postJson<ImdbAddResponse>("/api/corpora/imdb/add", payload),
};
