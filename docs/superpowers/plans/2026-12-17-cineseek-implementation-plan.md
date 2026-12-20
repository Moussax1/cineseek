# CineSeek Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build **CineSeek**, an offline-capable English Cinema Plot & Vibe Information Retrieval Workbench (with switchable Cranfield and TD Revision corpora) implementing Chapters 1–4 from scratch and served from a single FastAPI port.

**Architecture:** A pure-Python IR core (`preprocessing`, `indexer`, `query_parser`, `models`, `evaluation`) exposed via FastAPI (`/api/*`) and verified with `pytest` against exact course TD exercises, paired with a React + TypeScript + Vite + Tailwind + Recharts frontend (`SearchTab`, `IndexTab`, `EvaluateTab`) mounted as static assets by FastAPI in production/demo mode.

**Tech Stack:** Python 3.12 (`uv`), FastAPI, Uvicorn, Pydantic v2, NLTK (`PorterStemmer`, `WordNetLemmatizer`, `averaged_perceptron_tagger_eng`, `stopwords`), NumPy, Matplotlib, `ir_datasets`, `pytest`, React 18, TypeScript, Vite, Tailwind CSS, Recharts, Lucide React.

**Spec:** `docs/superpowers/specs/2026-12-17-mini-ir-system-design.md`

## Global Constraints

- **No `sklearn` / `rank_bm25` / Lucene:** Only `nltk` (`PorterStemmer`, `WordNetLemmatizer`, POS tagger, English stopwords) is permitted for NLP primitives; all indexing, TF-IDF, cosine, Boolean/Fuzzy AST, and evaluation math must be written from scratch.
- **Exact Course Formulas:** `idf(t, C) = log10(|C| / df(t, C))` (base-10, no smoothing); `TF-IDF(t, D) = tf(t, D) * idf(t, C)`; Fuzzy normalized weight `w(t, D) = TF-IDF(t, D) / max_{t' in D} TF-IDF(t', D)` (`0.0` if doc max is `0`).
- **Cranfield `qrels`:** Strictly filter `relevance > 0` as relevant (explicitly exclude `-1` non-relevant judgments).
- **Stopword Pruning:** Prune stopwords from Boolean/Fuzzy ASTs with `warnings`; never evaluate stopword leaves as `0.0`. Non-stopword OOV terms evaluate to `0.0` / `False`.
- **`implicit_op`:** Support `"AND" | "OR"` (default `"AND"` in Search UI; `"OR"` in Cranfield Batch Evaluation for Strict/Fuzzy Boolean). Explicitly mark Strict Boolean as unranked.
- **Full-Corpus `NOT`:** Evaluate `NOT` over all active corpus `doc_ids` (intersected with metadata filters when present) and return both `total_hits` and `top_k`.
- **100% Offline Runtime:** All corpora (`cineseek`, `cranfield`, `td_revision`) and NLTK data must be cached locally via `scripts/prepare_data.py` before running the server or tests.

## Review Focus

- **Zero-norm VSM query** (e.g., `"databases image"` in `td_revision` where `idf == 0.0` for every term, or an all-stopword query): `||q||_2 == 0` must return `[]` with a warning, never `ZeroDivisionError` or `NaN`. (Pinned in Task 5.)
- **All-stopword document** (`max_tfidf == 0.0`): Fuzzy weight normalization must yield `0.0` cleanly without division by zero. (Pinned in Task 3.)
- **`NOT` combined with metadata filters** (`year_min`/`year_max`/`genres`): `NOT comedy` with `year >= 2010` must exclude pre-2010 movies from results and `total_hits`. (Pinned in Task 5.)
- **Malformed Boolean syntax** (`"AND robot"`, `"(time travel"`, `"heist AND"`): Recursive-descent parser must raise `QueryParseError` (HTTP `400`), never `IndexError` or `500`. (Pinned in Task 4.)
- **Empty / non-UTF8 `.txt` upload or `|P| == 0` evaluation**: Upload rejects empty/invalid files with HTTP `400`; `evaluate_single_query` handles `|P| == 0` cleanly with `0.0` recall/silence metrics and no `ZeroDivisionError`. (Pinned in Tasks 6 and 7.)

---

### Task 1: Project Scaffolding & Offline Data Preparation

**Files:**
- Create: `pyproject.toml`
- Create: `.gitignore`
- Create: `scripts/prepare_data.py`
- Output: `data/cineseek/docs.json`, `data/cineseek/demo_queries.json`, `data/cranfield/docs.json`, `data/cranfield/queries.json`, `data/cranfield/qrels.json`, `data/td_revision/docs.json`

**Interfaces:**
- Produces offline JSON datasets consumed by `CorpusStore` (Task 7):
  - `data/cineseek/docs.json`: `list[{doc_id: str, title: str, year: int | None, genres: list[str], text: str}]` (1,500–2,000 English plots > 80 words)
  - `data/cineseek/demo_queries.json`: `list[{label: str, query: str, recommended_model: "vsm" | "fuzzy" | "boolean"}]`
  - `data/cranfield/docs.json`: `list[{doc_id: str, title: str, author: str, text: str}]`
  - `data/cranfield/queries.json`: `list[{query_id: str, text: str}]`
  - `data/cranfield/qrels.json`: `dict[str, list[str]]` (`relevance > 0` only)
  - `data/td_revision/docs.json`: `list[{doc_id: str, title: str, text: str}]` (`D1`–`D4` from `revision.docx` Ex. 3)

- [ ] **Step 1: Create `pyproject.toml` and `.gitignore`**

Write `pyproject.toml` with Python `>=3.12` and dependencies: `fastapi`, `uvicorn[standard]`, `python-multipart`, `pydantic>=2`, `nltk`, `numpy`, `matplotlib`, `ir_datasets`, `httpx`, `pytest`. Set `[tool.pytest.ini_options]` `pythonpath = ["."]`. Add `.gitignore` ignoring `.venv/`, `__pycache__/`, `.pytest_cache/`, `frontend/node_modules/`, `frontend/dist/`, and `data/nltk_data/`.

- [ ] **Step 2: Implement `scripts/prepare_data.py`**

Implement idempotent offline preparation functions:
- `build_td_revision(out_dir: Path) -> None`: Writes the exact 4 documents from `revision.docx` Ex. 3 (`D1`: `"image databases can get huge"`, `D2`: `"most image databases store image permanently"`, `D3`: `"image databases store image baby"`, `D4`: `"image databases store image databases store image image databases store image"`).
- `build_cranfield(out_dir: Path) -> None`: Loads `ir_datasets.load("cranfield")`, saves `docs.json`, `queries.json`, and `qrels.json` keeping only entries where `qrel.relevance > 0`.
- `build_cineseek(out_dir: Path, target_count: int = 1800) -> None`: Fetches public zero-auth English Wikipedia movie JSONs (`prust/wikipedia-movie-data` `movies-2010s.json`, `movies-2000s.json`, `movies-2020s.json`, `movies-1990s.json` via `httpx`, with `PacktPublishing/Elastic-Stack-8.x-Cookbook` `wiki_movie_plots_deduped.csv` as fallback), filters plots with `len(text.split()) > 80` and non-empty `title`/`genres`, deduplicates by `(title, year)`, samples/selects up to `1800` balanced across decades/genres, and writes `docs.json` + 7 curated `demo_queries.json` (`time travel AND paradox`, `robot stranded planet`, `heist AND bank NOT comedy`, `alien invasion earth`, `detective murder mystery`, `dream OR memory NOT horror`, `artificial intelligence space`).
- `download_nltk_data(nltk_dir: Path) -> None`: Downloads `stopwords`, `wordnet`, `omw-1.4`, `averaged_perceptron_tagger_eng` into `data/nltk_data` so runtime works offline.

- [ ] **Step 3: Run `uv sync` and `uv run python scripts/prepare_data.py`**

Run: `uv sync; uv run python scripts/prepare_data.py`
Expected: Downloads complete cleanly; prints counts `cineseek: 1500..2000 docs`, `cranfield: 1400 docs, 225 queries`, `td_revision: 4 docs`, and zero `-1` entries in `qrels.json`.

- [ ] **Step 4: Verify cached data invariants**

Run a one-line verification command checking `len(cineseek) >= 1500`, `len(cranfield_docs) == 1400`, `len(td_revision) == 4`, and `nltk` offline load from `data/nltk_data`.

- [ ] **Step 5: Commit**

```bash
git add pyproject.toml .gitignore scripts/prepare_data.py
git commit -m "chore: scaffold project and offline data preparation script"
```

---

### Task 2: Ch. 2 Text Preprocessing Pipeline

**Files:**
- Create: `backend/__init__.py`, `backend/app/__init__.py`, `backend/app/ir/__init__.py`
- Create: `backend/app/ir/preprocessing.py`
- Test: `backend/tests/test_preprocessing.py`

**Interfaces:**
- Produces in `backend/app/ir/preprocessing.py`:
  - `NormalizationMode = Literal["none", "porter", "lemmatize"]`
  - `IndexConfig(BaseModel)`: `use_stopwords: bool = True`, `max_df_ratio: float | None = None`, `normalization: NormalizationMode = "porter"`
  - `PipelineTrace(BaseModel)`: `raw_text: str`, `lowercased: str`, `raw_tokens: list[str]`, `after_stopwords: list[str]`, `normalized: list[str]`, `removed_stopwords: list[str]`
  - `get_stopwords() -> frozenset[str]`
  - `normalize_lexical(text: str) -> str`
  - `tokenize(text: str) -> list[str]`
  - `preprocess_text(text: str, config: IndexConfig) -> list[str]`
  - `preprocess_query_term(term: str, config: IndexConfig) -> str | None` (returns `None` if term is empty or removed as stopword)
  - `trace_pipeline(text: str, config: IndexConfig) -> PipelineTrace`

- [ ] **Step 1: Write failing tests in `backend/tests/test_preprocessing.py`**

Test:
- `test_lexical_accent_and_case_folding`: `"Café, ÉCOLE-101!"` -> `["cafe", "ecole", "101"]`
- `test_stopword_removal_and_none_mode`: removes `"the"`, `"is"`, `"and"` when `use_stopwords=True`, preserves when `False`.
- `test_porter_stemming`: `"retrieving retrieval retrieved"` -> `["retriev", "retriev", "retriev"]`
- `test_lemmatization_runs_pos_before_stopword_filter`: `"The cats were running quickly"` -> lemmas `["cat", "run", "quickly"]` (with `"the"` / `"be"` removed as stopwords after POS-aware lemmatization).
- `test_preprocess_query_term_stopword_returns_none`: `"the"` -> `None` when `use_stopwords=True`, `"the"` when `False`.

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest backend/tests/test_preprocessing.py -v`
Expected: FAIL with `ModuleNotFoundError: No module named 'backend.app.ir.preprocessing'`.

- [ ] **Step 3: Implement `backend/app/ir/preprocessing.py`**

Configure `nltk.data.path` to prepend `PROJECT_ROOT / "data" / "nltk_data"` so all lookups are offline. Implement `normalize_lexical` (`NFKD` strip combining marks + `.lower()`), `tokenize` (`re.findall(r"[a-z0-9]+", ...)`), WordNet POS mapping (`J->a`, `V->v`, `R->r`, default `n`) in `lemmatize` mode running `nltk.pos_tag` before filtering stopwords, and `trace_pipeline` returning exact stage outputs.

- [ ] **Step 4: Run tests to verify pass**

Run: `uv run pytest backend/tests/test_preprocessing.py -v`
Expected: PASS (5/5).

- [ ] **Step 5: Commit**

```bash
git add backend/
git commit -m "feat: implement Ch. 2 text preprocessing pipeline with trace"
```

---

### Task 3: Ch. 2 Weighting, Inverted Index & Small-Corpus Matrix

**Files:**
- Create: `backend/app/ir/indexer.py`
- Test: `backend/tests/test_revision_ex3.py`

**Interfaces:**
- Consumes: `IndexConfig`, `preprocess_text` (Task 2)
- Produces in `backend/app/ir/indexer.py`:
  - `DocumentRecord(BaseModel)`: `doc_id: str`, `title: str`, `text: str`, `year: int | None = None`, `genres: list[str] = []`, `author: str | None = None`
  - `TermPosting(dataclass)`: `doc_id: str`, `tf: int`, `tfidf: float`, `fuzzy_weight: float`
  - `TermEntry(dataclass)`: `term: str`, `df: int`, `idf: float`, `postings: list[TermPosting]`
  - `InvertedIndex(dataclass)`: `config: IndexConfig`, `docs: dict[str, DocumentRecord]`, `doc_order: list[str]`, `terms: dict[str, TermEntry]` (sorted keys), `doc_norms: dict[str, float]`, `doc_weights: dict[str, dict[str, float]]`, `doc_fuzzy_weights: dict[str, dict[str, float]]`, `doc_tfs: dict[str, dict[str, int]]`, `dropped_high_df_terms: frozenset[str]`, `build_ms: float`
  - `build_index(docs: list[DocumentRecord], config: IndexConfig) -> InvertedIndex`
  - `build_matrix(index: InvertedIndex) -> dict` (raises `ValueError` if `len(index.docs) > 25`; returns `doc_ids`, `terms`, `presence`, `tf`, `tfidf`)

- [ ] **Step 1: Write failing tests in `backend/tests/test_revision_ex3.py`**

Include tests covering:
- `test_revision_ex3_exact_weights_and_inverted_index`: Loads the 4 `revision.docx` Ex. 3 documents, runs `build_index(..., IndexConfig(use_stopwords=True, normalization="none"))` (noting `can`, `get`, `most` are NLTK English stopwords; assert exact values for the 5 Table 1 terms `databases`, `huge`, `image`, `permanently`, `store`):
  - `idf("databases") == pytest.approx(0.0)` and `idf("image") == pytest.approx(0.0)`
  - `idf("huge") == pytest.approx(math.log10(4 / 1))`
  - `idf("permanently") == pytest.approx(math.log10(4 / 1))`
  - `idf("store") == pytest.approx(math.log10(4 / 3))`
  - `TF-IDF("image", D4) == 0.0`, `TF-IDF("store", D4) == pytest.approx(3 * math.log10(4 / 3))`
  - Inverted index keys sorted alphabetically; postings sorted by `doc_id` with exact `tf`.
- `test_max_df_ratio_threshold`: Drops terms appearing in `> max_df_ratio` fraction of docs and records them in `dropped_high_df_terms`.
- `test_all_stopword_document_fuzzy_weights_zero_safe` *(Review Focus)*: Document `"the and is"` yields `doc_norms == 0.0` and `doc_fuzzy_weights == {}` with zero exceptions.
- `test_build_matrix_rejects_large_corpus`: Raises `ValueError` when `len(docs) > 25`, succeeds for `len(docs) == 4`.

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest backend/tests/test_revision_ex3.py -v`
Expected: FAIL with `ModuleNotFoundError: No module named 'backend.app.ir.indexer'`.

- [ ] **Step 3: Implement `backend/app/ir/indexer.py`**

Compute per-doc `Counter` of preprocessed tokens, apply optional `max_df_ratio` cutoff, compute exact `idf = math.log10(N / df)`, compute `tfidf = tf * idf`, compute `m_d = max(tfidf)` per doc and `fuzzy_weight = tfidf / m_d if m_d > 0 else 0.0`, compute L2 norm `math.sqrt(sum(w * w))`, store alphabetically sorted `terms` and doc-id-sorted `postings`.

- [ ] **Step 4: Run tests to verify pass**

Run: `uv run pytest backend/tests/test_revision_ex3.py -v`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/app/ir/indexer.py backend/tests/test_revision_ex3.py
git commit -m "feat: implement Ch. 2 TF-IDF indexer, inverted index, and matrix builder"
```

---

### Task 4: Ch. 3 Boolean/Fuzzy AST Parser & Stopword Pruning

**Files:**
- Create: `backend/app/ir/query_parser.py`
- Test: `backend/tests/test_query_parser.py`

**Interfaces:**
- Consumes: `IndexConfig`, `preprocess_query_term` (Task 2), `dropped_high_df_terms` (Task 3)
- Produces in `backend/app/ir/query_parser.py`:
  - `QueryParseError(ValueError)`
  - AST nodes (`dataclass`): `TermNode(raw_term: str, term: str)`, `NotNode(child: ASTNode)`, `AndNode(left: ASTNode, right: ASTNode)`, `OrNode(left: ASTNode, right: ASTNode)`
  - `ParsedQuery(dataclass)`: `ast: ASTNode | None`, `ast_repr: str`, `terms: list[str]`, `warnings: list[str]`
  - `parse_query(query: str, config: IndexConfig, implicit_op: Literal["AND", "OR"] = "AND", extra_stopwords: frozenset[str] = frozenset()) -> ParsedQuery`

- [ ] **Step 1: Write failing tests in `backend/tests/test_query_parser.py`**

Test:
- `test_precedence_not_and_or`: `"a OR b AND NOT c"` parses as `OR(a, AND(b, NOT(c)))`.
- `test_parentheses_override_precedence`: `"(a OR b) AND c"` parses as `AND(OR(a, b), c)`.
- `test_implicit_and_and_or`: `"time travel paradox"` inserts implicit `AND` or `OR` according to `implicit_op` (including across parentheses like `"robot (planet OR mars)"`).
- `test_stopword_pruning_simplifies_ast_with_warnings`: `"time AND the OR a"` prunes `"the"` and `"a"`, simplifies AST to `TermNode("time")`, and populates `warnings`—never leaves a `0.0` stopword leaf. `"NOT the"` or `"the AND of"` yields `ast=None` + warning.
- `test_non_stopword_oov_kept_in_ast`: `"xylophonez AND robot"` keeps `"xylophonez"` in AST with zero pruning warning.
- `test_malformed_queries_raise_query_parse_error` *(Review Focus)*: `""`, `"AND robot"`, `"robot AND"`, `"(robot OR mars"`, `"robot )"` all raise `QueryParseError`.

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest backend/tests/test_query_parser.py -v`
Expected: FAIL with `ModuleNotFoundError`.

- [ ] **Step 3: Implement `backend/app/ir/query_parser.py`**

Lex `(`, `)`, case-insensitive `AND`/`OR`/`NOT`, and word terms. Insert implicit `implicit_op` whenever a factor ends and the next token starts a factor (`TERM`, `NOT`, `(`). Parse via recursive descent (`or_expr -> and_expr -> not_expr -> primary`). Recursively normalize & prune leaves (`preprocess_query_term` or in `extra_stopwords`), simplifying `AndNode`/`OrNode`/`NotNode` when a child collapses to `None`, and render canonical `ast_repr`.

- [ ] **Step 4: Run tests to verify pass**

Run: `uv run pytest backend/tests/test_query_parser.py -v`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/app/ir/query_parser.py backend/tests/test_query_parser.py
git commit -m "feat: add Boolean/Fuzzy recursive-descent parser with stopword pruning"
```

---

### Task 5: Ch. 3 Retrieval Models, Metadata Filters & Score X-Ray

**Files:**
- Create: `backend/app/ir/models.py`
- Test: `backend/tests/test_models.py`

**Interfaces:**
- Consumes: `InvertedIndex`, `DocumentRecord` (Task 3); `ParsedQuery`, `parse_query`, AST nodes (Task 4); `preprocess_text` (Task 2)
- Produces in `backend/app/ir/models.py`:
  - `MetadataFilters(BaseModel)`: `year_min: int | None = None`, `year_max: int | None = None`, `genres: list[str] = []`
  - `SearchHit(BaseModel)`: `doc_id: str`, `title: str`, `year: int | None`, `genres: list[str]`, `snippet: str`, `score: float`, `angle_deg: float | None = None`, `matched_terms: list[str]`
  - `ModelSearchResult(BaseModel)`: `model: Literal["boolean", "vsm", "fuzzy"]`, `ranked: bool`, `total_hits: int`, `hits: list[SearchHit]`
  - `ExplainNode(BaseModel)`: `node_type: Literal["AND", "OR", "NOT", "TERM"]`, `label: str`, `raw_term: str | None = None`, `normalized_term: str | None = None`, `value: float`, `in_vocab: bool | None = None`, `children: list["ExplainNode"] = []`
  - `VsmTermBreakdown(BaseModel)`: `term: str`, `tf_doc: int`, `df: int`, `idf: float`, `w_doc: float`, `w_query: float`, `product: float`, `contribution_pct: float`
  - `ExplainResponse(BaseModel)`: `model: Literal["boolean", "vsm", "fuzzy"]`, `doc_id: str`, `score: float`, `angle_deg: float | None = None`, `doc_norm: float | None = None`, `query_norm: float | None = None`, `vsm_terms: list[VsmTermBreakdown] = []`, `ast_tree: ExplainNode | None = None`, `warnings: list[str] = []`
  - `filter_doc_ids(index: InvertedIndex, filters: MetadataFilters | None) -> list[str]`
  - `run_search(index: InvertedIndex, query: str, model: Literal["boolean", "vsm", "fuzzy", "all"], implicit_op: Literal["AND", "OR"] = "AND", filters: MetadataFilters | None = None, top_k: int = 50) -> tuple[str, list[str], dict[str, ModelSearchResult]]`
  - `explain_document(index: InvertedIndex, query: str, doc_id: str, model: Literal["boolean", "vsm", "fuzzy"], implicit_op: Literal["AND", "OR"] = "AND") -> ExplainResponse`

- [ ] **Step 1: Write failing tests in `backend/tests/test_models.py`**

Test:
- `test_vsm_matches_course_cosine_and_angle`: Computes exact cosine similarity & `angle_deg = degrees(arccos(score))` on `td_revision` query `"store huge"`.
- `test_vsm_zero_idf_query_returns_empty_with_warning` *(Review Focus)*: Query `"databases image"` on `td_revision` (`idf == 0.0` for both) returns `[]` with warning and no `ZeroDivisionError`/`NaN`.
- `test_strict_boolean_unranked_and_full_corpus_not`: `"NOT huge"` on `td_revision` returns `D2, D3, D4` (`total_hits == 3`, `ranked == False`).
- `test_fuzzy_boolean_scores_bounded_0_1_and_ranked`: `"huge OR store"` and `"NOT huge"` return scores in `[0.0, 1.0]` sorted descending, matching `min` / `max` / `1 - w`.
- `test_not_respects_metadata_filters` *(Review Focus)*: On a synthetic mini-corpus with years `2005` and `2018`, `"NOT comedy"` with `year_min=2010` excludes the `2005` document from both `hits` and `total_hits`.
- `test_explain_document_vsm_and_fuzzy_ast`: Asserts VSM `contribution_pct` sums to `100.0` and Fuzzy `ExplainNode` root value equals `search_fuzzy` score.

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest backend/tests/test_models.py -v`
Expected: FAIL with `ModuleNotFoundError`.

- [ ] **Step 3: Implement `backend/app/ir/models.py`**

Implement `filter_doc_ids`, Strict Boolean evaluator over candidate `doc_ids`, VSM cosine scorer using inverted index postings + `doc_norms` + clamped `arccos`, Fuzzy Boolean evaluator over candidate `doc_ids` (`min`, `max`, `1.0 - v`), snippet builder around first matched term, and `explain_document` building `VsmTermBreakdown` or `ExplainNode` tree.

- [ ] **Step 4: Run tests to verify pass**

Run: `uv run pytest backend/tests/test_models.py -v`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/app/ir/models.py backend/tests/test_models.py
git commit -m "feat: implement Strict Boolean, VSM, Fuzzy Boolean, metadata filters, and score X-ray"
```

---

### Task 6: Ch. 4 Evaluation Engine & 300-DPI Matplotlib Exporter

**Files:**
- Create: `backend/app/ir/evaluation.py`
- Test: `backend/tests/test_td4_eval.py`

**Interfaces:**
- Consumes: `InvertedIndex` (Task 3), `run_search` (Task 5)
- Produces in `backend/app/ir/evaluation.py`:
  - `RankMetricRow(BaseModel)`: `rank: int`, `doc_id: str`, `relevant: bool`, `precision: float`, `recall: float`, `noise: float`, `silence: float`
  - `InterpolatedPoint(BaseModel)`: `recall: float`, `precision: float`
  - `SingleEvalResponse(BaseModel)`: `total_relevant: int`, `retrieved_count: int`, `relevant_retrieved: int`, `ranks: list[RankMetricRow]`, `raw_curve: list[InterpolatedPoint]`, `interpolated_11pt: list[InterpolatedPoint]`, `avg_precision_11pt: float`
  - `BatchSeries(BaseModel)`: `label: str`, `query_count: int`, `interpolated_11pt: list[InterpolatedPoint]`, `mean_ap_11pt: float`
  - `compute_eval_from_ranked_docs(ranked_doc_ids: list[str], relevant_set: set[str], total_relevant_override: int | None = None) -> SingleEvalResponse`
  - `evaluate_batch_models(index: InvertedIndex, queries: list[dict], qrels: dict[str, list[str]], top_k: int = 100, query_limit: int | None = None, implicit_op: Literal["AND", "OR"] = "OR") -> list[BatchSeries]`
  - `evaluate_batch_normalizers(docs: list[DocumentRecord], base_config: IndexConfig, queries: list[dict], qrels: dict[str, list[str]], model: Literal["vsm", "fuzzy"] = "vsm", top_k: int = 100, query_limit: int | None = None, implicit_op: Literal["AND", "OR"] = "OR") -> list[BatchSeries]`
  - `render_eval_csv(single: SingleEvalResponse | None, series: list[BatchSeries]) -> str`
  - `render_eval_png(title: str, series: list[BatchSeries], raw_curve: list[InterpolatedPoint] | None = None) -> bytes` (300 DPI Matplotlib PNG)

- [ ] **Step 1: Write failing tests in `backend/tests/test_td4_eval.py`**

Test:
- `test_td4_ex1_exact_pr_and_11pt_interpolation`: Uses `td4.pdf` Ex. 1 (`10` relevant docs; ranked `["588", "620", "700", "344", "223", "676", "987", "346", "222", "100"]`, relevant `{"588", "620", "700", "676", "222"}`):
  - Rank 1: `P=1.0, R=0.1, Noise=0.0, Silence=0.9`
  - Rank 6: `P=4/6, R=0.4`
  - Rank 9: `P=5/9, R=0.5`
  - 11-pt interpolated: `r in [0.0..0.3] -> 1.0`, `r=0.4 -> 4/6`, `r=0.5 -> 5/9`, `r in [0.6..1.0] -> 0.0`.
- `test_td4_ex2_system_a_vs_system_b`: Uses `td4.pdf` Ex. 2 (`6` relevant docs; compares System A vs System B and verifies System A's `avg_precision_11pt` > System B's).
- `test_empty_relevant_set_zero_safe` *(Review Focus)*: `relevant_set = set()` yields `recall=0.0`, `silence=1.0`, `interpolated_11pt` all `0.0`, zero exceptions.
- `test_render_eval_png_returns_valid_png`: Asserts output starts with `\x89PNG\r\n\x1a\n`.

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest backend/tests/test_td4_eval.py -v`
Expected: FAIL with `ModuleNotFoundError`.

- [ ] **Step 3: Implement `backend/app/ir/evaluation.py`**

Use Matplotlib non-GUI `"Agg"` backend (`Figure`, `FigureCanvasAgg`) so PNG rendering is thread-safe and never opens a window. Implement exact `11`-point interpolation `[0.0, 0.1, ..., 1.0]` taking `max(p for r, p in raw_points if r >= target_r)` or `0.0` if no point reaches `target_r`.

- [ ] **Step 4: Run tests to verify pass**

Run: `uv run pytest backend/tests/test_td4_eval.py -v`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/app/ir/evaluation.py backend/tests/test_td4_eval.py
git commit -m "feat: implement Ch. 4 evaluation metrics, 11-pt PR interpolation, and CSV/PNG export"
```

---

### Task 7: Corpus Store, Schemas, FastAPI Routes & Single-Port Serving

**Files:**
- Create: `backend/app/ir/corpus_store.py`
- Create: `backend/app/schemas.py`
- Create: `backend/app/api/__init__.py`
- Create: `backend/app/api/corpora.py`, `backend/app/api/index.py`, `backend/app/api/search.py`, `backend/app/api/evaluate.py`
- Create: `backend/app/main.py`
- Test: `backend/tests/test_api.py`

**Interfaces:**
- Consumes: `IndexConfig`, `trace_pipeline` (Task 2); `DocumentRecord`, `InvertedIndex`, `build_index`, `build_matrix` (Task 3); `run_search`, `explain_document`, `MetadataFilters` (Task 5); `compute_eval_from_ranked_docs`, `evaluate_batch_models`, `evaluate_batch_normalizers`, `render_eval_csv`, `render_eval_png` (Task 6)
- Produces: FastAPI `app` in `backend/app/main.py` exposing all `/api/*` endpoints from Spec Section 6 + static serving of `frontend/dist` when present.

- [ ] **Step 1: Write failing tests in `backend/tests/test_api.py`**

Using `fastapi.testclient.TestClient(app)` (with lifespan context):
- `test_startup_loads_cineseek_and_facets`: `GET /api/corpora` returns `active_id == "cineseek"`, `doc_count >= 1500`, non-empty `years` and `genres`.
- `test_search_with_metadata_filters_and_explain`: `POST /api/search` on `cineseek` with `model="all"` and `year_min`/`genres` filter returns results; `POST /api/search/explain` returns VSM breakdown & Fuzzy AST tree.
- `test_matrix_endpoint_small_vs_large`: Switching to `td_revision` makes `GET /api/index/matrix` return `200` with `presence`, `tf`, `tfidf`; on `cineseek` it returns `400`.
- `test_upload_valid_and_invalid_txt` *(Review Focus)*: Valid `.txt` files create `"custom"` corpus and re-index; empty files or invalid non-UTF8 bytes return HTTP `400`.
- `test_live_custom_evaluate_and_png_export`: `POST /api/evaluate/single` with `query_text`, `relevant_doc_ids` works on `cineseek`; `POST /api/evaluate/export/png` returns `200` with `image/png`.

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest backend/tests/test_api.py -v`
Expected: FAIL with `ModuleNotFoundError`.

- [ ] **Step 3: Implement `corpus_store.py`, `schemas.py`, `api/*.py`, and `main.py`**

Ensure `CorpusStore` loads `cineseek`, `cranfield`, and `td_revision` from `data/` at startup (defaulting active corpus to `cineseek`, `IndexConfig(use_stopwords=True, normalization="porter")`), caches batch evaluation results per `(corpus_id, config_hash, mode, query_limit, implicit_op)`, maps `QueryParseError` and `ValueError` cleanly to HTTP `400`, enables CORS for `http://localhost:5173`, and serves `frontend/dist/` at `/` (with SPA fallback excluding `/api`) when `frontend/dist/index.html` exists.

- [ ] **Step 4: Run full backend test suite**

Run: `uv run pytest backend/tests -v`
Expected: ALL tests pass.

- [ ] **Step 5: Commit**

```bash
git add backend/app/
git commit -m "feat: wire FastAPI endpoints, CorpusStore, and single-port static serving"
```

---

### Task 8: Frontend Foundation, Types, API Client & TopBar

**Files:**
- Create: `frontend/package.json`, `frontend/vite.config.ts`, `frontend/tsconfig.json`, `frontend/index.html`, `frontend/src/index.css`
- Create: `frontend/src/types/ir.ts`, `frontend/src/api/client.ts`
- Create: `frontend/src/components/TopBar.tsx`, `frontend/src/App.tsx`, `frontend/src/main.tsx`

**Interfaces:**
- Consumes: Backend `/api/*` contract (Task 7)
- Produces: Typed `api` client, `TopBar` with Corpus switcher (`CineSeek` | `Cranfield` | `TD Revision` | `Custom .txt` upload), Ch. 2 Pipeline controls (`Stopwords`, `Max DF %`, `Normalization`), live index stats, and 3-tab navigation shell (`Search & Models`, `Indexing Lab`, `Evaluation Lab`).

- [ ] **Step 1: Initialize Vite + React + TS + Tailwind + Recharts + Lucide**

Scaffold `frontend/` (using `npm create vite@latest` or explicit config + `npm install recharts lucide-react tailwindcss @tailwindcss/vite`), configure `vite.config.ts` with `/api` proxy to `http://127.0.0.1:8000`.

- [ ] **Step 2: Create `frontend/src/types/ir.ts` and `frontend/src/api/client.ts`**

Define TypeScript interfaces matching `backend/app/schemas.py` 1:1 and typed fetch helpers (including multipart upload and Blob download helpers for CSV/PNG).

- [ ] **Step 3: Build `TopBar.tsx` and `App.tsx` shell**

Implement a clean, high-contrast academic cinema-workbench light palette (`#F8F9FB` canvas, `#FFFFFF` cards, `#1D4ED8` / `#0F766E` accents, monospace/tabular numerals for IR metrics), persistent `TopBar` with corpus switcher, `.txt` upload trigger, Ch. 2 controls (`Stopwords`, `Max DF`, `None | Porter | Lemma`), and 3 tab buttons.

- [ ] **Step 4: Verify TypeScript & Vite build**

Run: `cd frontend; npx tsc --noEmit; npm run build`
Expected: 0 TypeScript errors; `frontend/dist/index.html` generated.

- [ ] **Step 5: Commit**

```bash
git add frontend/
git commit -m "feat: scaffold CineSeek React/Vite/Tailwind frontend and TopBar"
```

---

### Task 9: Search Tab, Live Cosine Angle SVG & Interactive AST/Score X-Ray Drawer

**Files:**
- Create: `frontend/src/components/CosineAnglePlot.tsx`
- Create: `frontend/src/components/ExplainDrawer.tsx`
- Create: `frontend/src/components/ResultCard.tsx`
- Create: `frontend/src/tabs/SearchTab.tsx`
- Modify: `frontend/src/App.tsx`

**Interfaces:**
- Consumes: `api.search`, `api.explain`, `api.getDemoQueries`, `facets` from `TopBar`/`App` (Task 8)
- Produces: Complete `SearchTab` with semi-structured Year/Genre filters, `implicit_op` toggle, 3-model comparison + unranked badge on Strict Boolean, `CosineAnglePlot`, and `ExplainDrawer`.

- [ ] **Step 1: Implement `CosineAnglePlot.tsx`**

Render a 2D radial SVG (first-quadrant $0^\circ$–$90^\circ$ fan with concentric norm/similarity arcs) plotting $\vec{q}$ along the $0^\circ$ axis and the top 5–8 VSM hits at $\theta = \text{angle\_deg}$, with rank labels, truncated titles, and hover tooltips showing `SIM(d, q)` and $\theta^\circ$.

- [ ] **Step 2: Implement `ExplainDrawer.tsx`**

Slide-over drawer triggered by clicking **Explain Score** on any `ResultCard`:
- **VSM view:** Shows `angle_deg`, `||D||_2`, `||q||_2`, cosine formula values, and term-by-term table + horizontal contribution `%` bars (`tf_doc`, `df`, `idf`, `w_doc`, `w_query`).
- **Strict / Fuzzy Boolean view:** Recursive color-coded operator tree rendering `AND` (`min`), `OR` (`max`), `NOT` (`1 - w`), and leaf nodes (`raw_term -> normalized_term`, `value`, `in_vocab` badge).

- [ ] **Step 3: Implement `ResultCard.tsx` and `SearchTab.tsx`**

Wire query input, preloaded CineSeek demo query chips, collapsible Year range + Genre filter bar, `implicit_op` (`AND` / `OR`) toggle, AST + dropped-stopword `warnings` banner, 3-column or single-model view (explicitly labeling Strict Boolean as `Unranked — Match Order`), matched-term highlighting in snippets, and document detail modal.

- [ ] **Step 4: Verify TypeScript & Vite build**

Run: `cd frontend; npx tsc --noEmit; npm run build`
Expected: 0 TypeScript errors, clean build.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/ frontend/src/tabs/SearchTab.tsx frontend/src/App.tsx
git commit -m "feat: implement SearchTab, CosineAnglePlot SVG, and AST/VSM ExplainDrawer"
```

---

### Task 10: Indexing & Inverted Index Lab Tab + Small-Corpus Matrix

**Files:**
- Create: `frontend/src/tabs/IndexTab.tsx`
- Modify: `frontend/src/App.tsx`

**Interfaces:**
- Consumes: `api.tracePipeline`, `api.listTerms`, `api.getTermPostings`, `api.getMatrix` (Task 8)
- Produces: `IndexTab` showing Ch. 2 5-step pipeline breakdown, searchable Inverted Index Explorer, and conditional Document–Term Matrix (`|C| <= 25`).

- [ ] **Step 1: Implement `IndexTab.tsx`**

Build three focused panels:
1. **Live 5-Step Pipeline Stepper:** Textarea (pre-filled with a sample movie plot or custom sentence) showing Step 1 (lowercase/accents/tokens) -> Step 2 (stopwords removed) -> Step 3 (active normalization) -> Step 4 (resulting TF map).
2. **Inverted Index Explorer:** Search input + paginated dictionary table (`Term`, `df`, `idf`) + click-to-inspect postings panel (`doc_id`, `tf`, `TF-IDF`, `Fuzzy w`).
3. **Small-Corpus Document–Term Matrix:** Automatically shown when `activeCorpus.doc_count <= 25` (with an explanatory banner for larger corpora), featuring `Presence (0/1) | TF | TF-IDF` mode toggle matching `revision.docx` Ex. 3.

- [ ] **Step 2: Verify TypeScript & Vite build**

Run: `cd frontend; npx tsc --noEmit; npm run build`
Expected: 0 TypeScript errors, clean build.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/tabs/IndexTab.tsx frontend/src/App.tsx
git commit -m "feat: implement IndexTab pipeline stepper, inverted index explorer, and small-corpus matrix"
```

---

### Task 11: Evaluation Lab Tab, Live *Pertinence Utilisateur* Judge & Single-Port Verification

**Files:**
- Create: `frontend/src/components/PRChart.tsx`
- Create: `frontend/src/tabs/EvaluateTab.tsx`
- Modify: `frontend/src/App.tsx`

**Interfaces:**
- Consumes: `api.listEvalQueries`, `api.evalSingle`, `api.evalBatch`, `api.exportCsv`, `api.exportPng`, `api.search` (Task 8)
- Produces: `EvaluateTab` supporting both Cranfield automated benchmarks and Live CineSeek *Pertinence Utilisateur* judging, plus CSV and 300-DPI PNG exports.

- [ ] **Step 1: Implement `PRChart.tsx` using Recharts**

Render interactive multi-series Precision–Recall curves (raw or 11-point interpolated `0.0..1.0`) with crisp gridlines, legend (`MAP@11`), and responsive container.

- [ ] **Step 2: Implement `EvaluateTab.tsx`**

Support two modes:
- **Cranfield Benchmark Mode:** Single-query selector (225 queries) with per-rank table (`Rank`, `Doc ID`, `Pertinent`, `Precision`, `Recall`, `Noise`, `Silence`) + Batch Comparison (`VSM vs Fuzzy vs Strict Boolean` or `None vs Porter vs Lemmatization`, defaulting `implicit_op="OR"` for Strict/Fuzzy Boolean).
- **Live *Pertinence Utilisateur* Judge Mode:** Run any query on `cineseek` (or `custom`), display returned results with one-click **Pertinent / Non Pertinent** toggles + optional total relevant $|P|$ override, and dynamically recompute via `/api/evaluate/single` to redraw `PRChart` live.
- Include **Export CSV** and **Export 300-DPI PNG** action buttons wired to backend export endpoints.

- [ ] **Step 3: Build frontend and verify full single-port FastAPI serving + all `pytest` suites**

Run:
1. `cd frontend; npx tsc --noEmit; npm run build`
2. `uv run pytest backend/tests -v`
3. Start `uv run uvicorn backend.app.main:app --port 8000` and verify `http://127.0.0.1:8000/` returns HTTP `200` (HTML) and `/api/corpora` returns `cineseek` (`active_id == "cineseek"`).

- [ ] **Step 4: Commit**

```bash
git add frontend/src/components/PRChart.tsx frontend/src/tabs/EvaluateTab.tsx frontend/src/App.tsx
git commit -m "feat: implement Evaluation Lab with live Pertinence Utilisateur judge and report exports"
```

---

## Self-Review Checklist (Completed)
- **Spec Coverage:** CineSeek offline plots + Year/Genre filters (Task 1, 5, 9), Cranfield `relevance > 0` & TD Revision (Task 1, 3, 6), 5-step pipeline + `None`/`Porter`/`Lemma` + `log10(|C|/df)` (Task 2, 3), Stopword AST pruning + `implicit_op` + full-corpus `NOT` (Task 4, 5), Cosine Angle SVG + AST/VSM Score X-Ray Drawer (Task 5, 9), Small-corpus matrix `|C| <= 25` (Task 3, 10), Live *Pertinence Utilisateur* Judge + CSV/300-DPI PNG (Task 6, 11).
- **Type Consistency:** `IndexConfig`, `MetadataFilters`, `ExplainNode`, `SingleEvalResponse`, `BatchSeries`, and `/api/*` paths match across Python schemas, TypeScript interfaces, and UI tasks.
- **Review Focus Pinned:** All 5 failure modes have dedicated tests pinned to Tasks 3, 4, 5, 6, and 7.
