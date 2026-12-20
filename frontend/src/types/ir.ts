export type NormalizationMode = "none" | "porter" | "lemmatize";
export type RetrievalModel = "boolean" | "vsm" | "fuzzy";
export type ImplicitOp = "AND" | "OR";

export interface IndexConfig {
  use_stopwords: boolean;
  max_df_ratio: number | null;
  normalization: NormalizationMode;
}

export interface CorpusSummary {
  id: string;
  name: string;
  doc_count: number;
  query_count: number;
  has_qrels: boolean;
}

export interface FacetsResponse {
  year_min: number | null;
  year_max: number | null;
  genres: string[];
}

export interface CorporaListResponse {
  active_id: string;
  config: IndexConfig;
  corpora: CorpusSummary[];
  facets: FacetsResponse;
  doc_count: number;
  vocab_size: number;
  build_ms: number;
}

export interface IndexStatsResponse {
  active_id: string;
  doc_count: number;
  vocab_size: number;
  build_ms: number;
  config: IndexConfig;
  facets: FacetsResponse;
}

export interface DemoQueryItem {
  label: string;
  query: string;
  recommended_model: RetrievalModel;
}

export interface MetadataFilters {
  year_min?: number | null;
  year_max?: number | null;
  genres?: string[];
}

export interface SearchHit {
  doc_id: string;
  title: string;
  year: number | null;
  genres: string[];
  snippet: string;
  score: number;
  angle_deg: number | null;
  matched_terms: string[];
}

export interface ModelSearchResult {
  model: RetrievalModel;
  ranked: boolean;
  total_hits: number;
  hits: SearchHit[];
}

export interface SearchResponse {
  ast_repr: string;
  warnings: string[];
  results_by_model: Record<string, ModelSearchResult>;
}

export interface ExplainNode {
  node_type: "AND" | "OR" | "NOT" | "TERM";
  label: string;
  raw_term?: string | null;
  normalized_term?: string | null;
  value: number;
  in_vocab?: boolean | null;
  children: ExplainNode[];
}

export interface VsmTermBreakdown {
  term: string;
  tf_doc: number;
  df: number;
  idf: number;
  w_doc: number;
  w_query: number;
  product: number;
  contribution_pct: number;
}

export interface ExplainResponse {
  model: RetrievalModel;
  doc_id: string;
  score: number;
  angle_deg: number | null;
  doc_norm: number | null;
  query_norm: number | null;
  vsm_terms: VsmTermBreakdown[];
  ast_tree: ExplainNode | null;
  warnings: string[];
}

export interface DocumentTermWeight {
  term: string;
  tf: number;
  idf: number;
  tfidf: number;
  fuzzy_weight: number;
}

export interface DocumentDetailResponse {
  doc_id: string;
  title: string;
  year: number | null;
  genres: string[];
  author: string | null;
  text: string;
  doc_norm: number;
  terms: DocumentTermWeight[];
}

export interface TraceResponse {
  config: IndexConfig;
  raw_text: string;
  lowercased: string;
  raw_tokens: string[];
  removed_stopwords: string[];
  after_stopwords: string[];
  normalized: string[];
  tf_map: Record<string, number>;
}

export interface TermPostingDTO {
  doc_id: string;
  tf: number;
  tfidf: number;
  fuzzy_weight: number;
}

export interface TermListItem {
  term: string;
  df: number;
  idf: number;
  postings_preview: TermPostingDTO[];
}

export interface TermsPageResponse {
  total_terms: number;
  items: TermListItem[];
}

export interface TermDetailResponse {
  term: string;
  df: number;
  idf: number;
  postings: TermPostingDTO[];
}

export interface MatrixResponse {
  doc_ids: string[];
  terms: string[];
  presence: number[][];
  tf: number[][];
  tfidf: number[][];
}

export interface EvalQueryItem {
  query_id: string;
  text: string;
  relevant_count: number;
}

export interface RankMetricRow {
  rank: number;
  doc_id: string;
  relevant: boolean;
  precision: number;
  recall: number;
  noise: number;
  silence: number;
}

export interface InterpolatedPoint {
  recall: number;
  precision: number;
}

export interface SingleEvalAPIResponse {
  total_relevant: number;
  retrieved_count: number;
  relevant_retrieved: number;
  ranks: RankMetricRow[];
  raw_curve: InterpolatedPoint[];
  interpolated_11pt: InterpolatedPoint[];
  avg_precision_11pt: number;
  query_text: string;
  hits: SearchHit[];
}

export interface BatchSeries {
  label: string;
  query_count: number;
  interpolated_11pt: InterpolatedPoint[];
  mean_ap_11pt: number;
}

export interface BatchEvalResponse {
  mode: "models" | "normalizers";
  series: BatchSeries[];
}

export interface ImdbFilmPreview {
  imdb_id: string;
  title: string;
  year: number | null;
  genres: string[];
  text: string;
  word_count: number;
  source: "imdb" | "wikipedia" | "imdb+wikipedia";
}

export interface ImdbAddResponse extends IndexStatsResponse {
  doc_id: string;
}
