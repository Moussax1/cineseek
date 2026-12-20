# CineSeek — Mini Information Retrieval System Design Specification

- **Date:** 2026-12-17 (Updated 2026-12-18)
- **Project Brand:** **CineSeek** — English Cinema Plot & Vibe Information Retrieval Workbench
- **Module:** Techniques d'indexation et de référencement (`LIM3-A-S1`, Dr. Fatma HMISSI)
- **Target Delivery:** Before `2026-12-28 00:00` (`Rendu-rapport du Projet`)
- **Workspace:** `c:\Users\yasso\Desktop\Indexation project`

---

## 1. Intent & Why

Build **CineSeek**, an interactive English Information Retrieval (IR) workbench built around **1,500–2,000 English movie plot summaries** (with structured Year and Genre metadata), while preserving switchable **Cranfield** (automated 225-query benchmark) and **TD Revision** (exact 4-document class exercise) corpora plus custom `.txt` upload.

Every retrieval, indexing, and evaluation stage faithfully implements Chapters 1–4 and the course TDs (`revision.docx`, `td4.pdf`) from scratch in Python:

1. **Ch. 1–2 (Indexing Pipeline & Inverted Index + Semi-Structured Filtering):** Configurable 5-step automatic text indexing pipeline (`None` / `Porter` / `Lemmatization`), exact `tf` / `idf` / `TF-IDF` weighting, inspectable inverted index, small-corpus Document–Term Matrix ($|C| \le 25$), and Year/Genre metadata filters (**Ch. 1 Problem 3**).
2. **Ch. 3 (Classical IR Models & X-Ray Visualization):** Side-by-side retrieval across **Strict Boolean** (unranked), **Vector Space Model (TF-IDF + Cosine)**, and **Fuzzy Logic Boolean**, backed by a **Live Cosine Angle Visualizer** ($\theta = \arccos(\text{SIM}(d, q))$) and an **Interactive AST & Score X-Ray Drawer**.
3. **Ch. 4 (IR System Evaluation + Live *Pertinence Utilisateur*):** Automated Cranfield single-query & multi-query benchmarks **plus** a live user-relevance judge for CineSeek queries, computing **Precision**, **Recall**, **Noise** ($1 - P$), **Silence** ($1 - R$), raw P–R curves, **11-point interpolated P–R curves**, and **CSV + 300-DPI PNG** report exports.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- **Exact course fidelity:** Every weighting and evaluation formula matches the course slides (`log10(|C| / df)` with no smoothing, `TF-IDF = tf * idf`, `min`/`max`/`1 - w` fuzzy operators over per-document max-normalized weights, exact 11-point P–R interpolation).
- **Zero-black-box IR core:** Pure Python implementation of tokenization, stopword filtering + AST pruning, TF-IDF matrices, inverted index, recursive-descent Boolean AST parser, scoring, score explanation trees, and evaluation metrics (`nltk` used solely for `PorterStemmer`, `WordNetLemmatizer`, POS tagger, and English stopword list; **no `sklearn` / `rank_bm25` / Lucene**).
- **100% offline runtime:** Pre-cache CineSeek plots, Cranfield (`ir_datasets`), and NLTK corpora locally in `data/` via `scripts/prepare_data.py` so live demos and grading require zero internet access.
- **Single-command demo mode:** FastAPI serves the compiled React/Vite `dist/` bundle and `/api/*` endpoints from port `8000`.

### Non-Goals
- Web crawling, multimedia (poster/video/audio) indexing, neural/dense embeddings, or non-English indexing.
- Authentication, multi-user persistence, or external databases (in-memory corpus/index store is fast and sufficient for ~1,500–2,000 docs).

### Anti-Goals
- Calling `TfidfVectorizer` or any library that hides or alters course `log10` IDF / smoothing formulas.
- Evaluating stopword leaves as `0.0` in Boolean/Fuzzy ASTs (which silently zeroes out implicit `AND` queries).
- Relying on live internet downloads during app startup or defense.

---

## 3. Approaches Considered

Three architectures were debated for the 11-day timeline:

1. **Python + Streamlit** — Fast single-language prototype, but full-script reruns and rigid widget layout hinder custom SVG cosine-angle plots, interactive AST X-Ray drawers, and live relevance judging.
2. **Pure Client-Side TypeScript + Vite** — Zero-backend static site, but lacks canonical Python `nltk` lemmatization alongside Porter stemming and report-grade Matplotlib exports.
3. **Python FastAPI (`uv`) + React / Vite (TypeScript, Tailwind, Recharts)** *(Selected)* — Canonical Python IR/NLP (`nltk` Porter + WordNet lemmatizer + `pytest` verification + `matplotlib` 300-DPI PNG exports) paired with a bespoke interactive React workbench, served from one FastAPI port in demo/production mode.

---

## 4. Architecture & Folder Structure

```text
Indexation project/
├── pyproject.toml                  # uv-managed Python 3.12 deps (fastapi, uvicorn, nltk, numpy, matplotlib, ir_datasets, pytest, python-multipart)
├── scripts/
│   └── prepare_data.py             # One-time offline download/cache of CineSeek plots, Cranfield, TD Revision & NLTK data
├── data/
│   ├── cineseek/
│   │   ├── docs.json               # 1,500-2,000 English movie plots [{doc_id, title, year, genres, text}]
│   │   └── demo_queries.json       # 6-8 curated CineSeek one-click demo queries
│   ├── cranfield/
│   │   ├── docs.json               # 1,400 docs [{doc_id, title, text, author}]
│   │   ├── queries.json            # 225 queries [{query_id, text}]
│   │   └── qrels.json              # {query_id: [relevant_doc_id, ...]} filtered relevance > 0 (excludes -1)
│   └── td_revision/
│       └── docs.json               # Exact 4 docs from revision.docx Ex. 3 (D1-D4)
├── backend/
│   ├── app/
│   │   ├── main.py                 # FastAPI app, CORS (dev), static dist mount (prod/demo), startup load of cineseek
│   │   ├── schemas.py              # Pydantic request/response models (search, explain, matrix, evaluate, filters)
│   │   ├── api/
│   │   │   ├── corpora.py          # /api/corpora endpoints (list, select, upload .txt, doc detail, metadata facets)
│   │   │   ├── index.py            # /api/index endpoints (rebuild, trace, terms, term postings, small-corpus matrix)
│   │   │   ├── search.py           # /api/search & /api/search/explain endpoints (with Year/Genre filters & implicit_op)
│   │   │   └── evaluate.py         # /api/evaluate endpoints (single, batch, live custom judge, CSV & PNG export)
│   │   └── ir/
│   │       ├── preprocessing.py    # Ch. 2: case folding, accent strip, regex tokenize, stopwords + max_df, None/Porter/Lemma
│   │       ├── indexer.py          # Ch. 2: inverted index, presence/tf/tf-idf matrices, exact log10(|C|/df), fuzzy weights
│   │       ├── query_parser.py     # Ch. 3: lexer + recursive-descent AST (NOT > AND > OR, parens, implicit_op, stopword pruning)
│   │       ├── models.py           # Ch. 3: Strict Boolean, VSM (cosine), Fuzzy Boolean + per-doc Explain payloads
│   │       ├── evaluation.py       # Ch. 4: P, R, Noise, Silence, 11-pt interpolated PR, mean PR across queries
│   │       └── corpus_store.py     # In-memory registry of loaded corpora + active IndexConfig & InvertedIndex
│   └── tests/
│       ├── test_revision_ex3.py    # Exact match against revision.docx Ex. 3 (normalization="none", idf==0.0 for databases/image)
│       ├── test_td4_eval.py        # Exact match against td4.pdf Ex. 1 & 2 (P, R, 11-pt interpolated PR)
│       ├── test_query_parser.py    # Precedence (NOT>AND>OR), parens, implicit AND/OR, stopword pruning, full-corpus NOT, Fuzzy [0,1]
│       └── test_api.py             # FastAPI TestClient tests (corpora, filters, search, explain, matrix, evaluate, upload, PNG)
├── frontend/
│   ├── package.json                # React 18, TypeScript, Vite, Tailwind CSS, Recharts, Lucide icons
│   ├── vite.config.ts              # Dev proxy `/api` -> `http://localhost:8000`
│   └── src/
│       ├── api/client.ts           # Typed fetch wrappers for /api/*
│       ├── types/ir.ts             # Shared TypeScript interfaces matching Pydantic schemas
│       ├── components/
│       │   ├── TopBar.tsx          # CineSeek brand, Corpus switcher, Ch. 2 pipeline controls, live stats
│       │   ├── CosineAnglePlot.tsx # Ch. 3 Slide 21: 2D radial SVG vector angle visualizer
│       │   ├── ExplainDrawer.tsx   # Interactive VSM term-contribution chart & Boolean/Fuzzy AST tree viewer
│       │   ├── ResultCard.tsx      # Movie/doc card with metadata badges, highlighted snippets, Explain & Judge controls
│       │   └── PRChart.tsx         # Recharts raw & 11-pt interpolated Precision-Recall visualizer
│       └── tabs/
│           ├── SearchTab.tsx       # Query bar, demo chips, Year/Genre filters, implicit_op toggle, 3-model results, Cosine SVG, Explain Drawer
│           ├── IndexTab.tsx        # Live 5-step Pipeline Stepper, Inverted Index Explorer, Small-Corpus Matrix (|C| <= 25)
│           └── EvaluateTab.tsx     # Cranfield single/batch PR Lab + Live CineSeek Pertinence Utilisateur Judge + CSV/PNG export
└── docs/
    └── superpowers/specs/
        └── 2026-12-17-mini-ir-system-design.md
```

---

## 5. Exact IR Algorithms, Spec Patches & Data Flow

### 5.1 Primary CineSeek Corpus & Semi-Structured Metadata (`scripts/prepare_data.py`)
- **Offline Build (`prepare_data.py`):**
  1. Downloads English Wikipedia movie data (`prust/wikipedia-movie-data` JSONs / `wiki_movie_plots_deduped.csv` zero-auth public GitHub raw source), filters to English films with rich plots (`len(text.split()) > 80`), normalizes fields (`doc_id`, `title`, `year: int`, `genres: list[str]`, `text`), and selects **1,500–2,000 well-known/representative films** into `data/cineseek/docs.json` alongside curated demo queries in `data/cineseek/demo_queries.json`.
  2. Downloads `cranfield` via `ir_datasets` into `data/cranfield/` (`docs.json`, `queries.json`, `qrels.json` strictly filtering `relevance > 0` and excluding `-1`).
  3. Writes `data/td_revision/docs.json` containing the exact 4 English documents from `revision.docx` Exercise 3.
  4. Downloads required NLTK packages (`stopwords`, `wordnet`, `omw-1.4`, `averaged_perceptron_tagger_eng`) locally so startup and runtime are **100% offline**.
- **Semi-Structured Filtering (Ch. 1 Problem 3):** Search requests accept optional `filters: { year_min?: number, year_max?: number, genres?: string[] }`. Metadata filtering restricts the candidate document set cleanly while preserving corpus-level IDF statistics over the active corpus.

### 5.2 Ch. 2 Preprocessing Pipeline (`backend/app/ir/preprocessing.py`)
Given raw English text and `IndexConfig(use_stopwords: bool, max_df_ratio: float | None, normalization: "none" | "porter" | "lemmatize")`:
1. **Case folding & accent stripping:** `unicodedata.normalize("NFKD", text)`, strip combining diacritics, `.lower()`.
2. **Tokenization:** Extract alphanumeric word tokens via regex `r"[a-z0-9]+"`.
3. **Stopword elimination:** If `use_stopwords=True`, drop tokens in NLTK's English stopword set. Optional corpus-level threshold drops any term with `df(t, C) / |C| > max_df_ratio`.
4. **Normalization:**
   - `"none"`: tokens unchanged.
   - `"porter"`: `nltk.stem.PorterStemmer().stem(tok)`.
   - `"lemmatize"`: `nltk.pos_tag(tokens)` mapped to WordNet POS (`J->a`, `V->v`, `R->r`, default `n`) + `WordNetLemmatizer().lemmatize(tok, pos)` *before* stopword removal (matching Ch. 2 Slides 37–38).

### 5.3 Ch. 2 Weighting, Inverted Index & Small-Corpus Matrix (`backend/app/ir/indexer.py`)
- Corpus size $N = |C|$.
- Raw count $tf(t, D)$ and binary presence $b(t, D) \in \{0, 1\}$.
- Document frequency $df(t, C) = |\{D \in C : tf(t, D) > 0\}|$.
- Inverse document frequency (base-10 log, no smoothing):
  $$idf(t, C) = \log_{10}\left(\frac{|C|}{df(t, C)}\right)$$
- Weight:
  $$\text{TF-IDF}(t, D) = tf(t, D) \cdot idf(t, C)$$
- **Fuzzy normalized weight per document:**
  $$m_D = \max_{t' \in D} \text{TF-IDF}(t', D), \qquad w_{\text{fuzzy}}(t, D) = \begin{cases} \frac{\text{TF-IDF}(t, D)}{m_D} & \text{if } m_D > 0 \\ 0.0 & \text{otherwise} \end{cases}$$
- **Inverted Index:** Alphabetically sorted dictionary `{term: {df, idf, postings: [{doc_id, tf, tfidf, fuzzy_weight}]}}` sorted by `doc_id`, plus precomputed L2 norm $\|D\|_2$ per document.
- **Small-Corpus Document–Term Matrix (`GET /api/index/matrix`):** Available whenever $|C| \le 25$ (e.g., `td_revision` or small `custom` uploads), returning rows = docs, columns = sorted vocabulary terms, and values for `presence` (`0/1`), `tf`, and `tfidf`.

### 5.4 Ch. 3 Query Parsing, Stopword Pruning & Retrieval Models (`query_parser.py`, `models.py`)
- **Boolean/Fuzzy Lexer & Recursive-Descent Parser:**
  - Supports case-insensitive operators `AND`, `OR`, `NOT`, parentheses `(`, `)`, and terms.
  - Precedence: `NOT` (unary prefix) > `AND` > `OR`.
  - Configurable `implicit_op: "AND" | "OR"` inserted between adjacent expressions lacking an explicit binary operator (default `"AND"` in Search UI; `"OR"` in Cranfield Batch Evaluation for Strict/Fuzzy Boolean so multi-word natural queries don't collapse to 0 hits).
- **Patch 1 — Stopword Pruning in Boolean/Fuzzy AST:**
  - Before/during AST simplification, each leaf term is passed through the active preprocessor:
    - If it is a stopword (or filtered out by `use_stopwords` / `max_df_ratio`), it is **pruned from the AST** and recorded in `warnings` (never evaluated as `0.0`!):
      - `AND(A, <pruned>)` $\rightarrow$ `A`
      - `OR(A, <pruned>)` $\rightarrow$ `A`
      - `NOT(<pruned>)` $\rightarrow$ `<pruned>` (dropped with warning)
    - If *all* leaves in the query are pruned, the parser produces `EmptyQuery` $\rightarrow$ `0` results + clear warning.
    - If a term is a **non-stopword** absent from the corpus vocabulary (OOV), it stays as a leaf and evaluates to `0.0` / `False`.
- **Model 1 — Strict Boolean (Unranked):**
  - Evaluates AST over presence (`True`/`False`).
  - `NOT` is evaluated over **all active corpus `doc_ids`** (minus any metadata filter exclusions), returning `total_hits` and up to `top_k` documents ordered by `doc_id`, explicitly tagged `ranked: false` ("Unranked — Match Order").
- **Model 2 — Vector Space Model (VSM):**
  - Query tokenized/normalized identically to docs, weighted $w(t, q) = tf(t, q) \cdot idf(t, C)$.
  - Cosine similarity $\text{SIM}(D, q) = \frac{\sum_{t \in q \cap D} w(t, D) \cdot w(t, q)}{\|D\|_2 \cdot \|q\|_2}$ (returns `[]` cleanly if $\|q\|_2 = 0$), ranked descending by `score > 0`, returning `angle_deg = degrees(arccos(clamp(score, -1.0, 1.0)))` for the Cosine Angle Visualizer.
- **Model 3 — Fuzzy Boolean:**
  - Evaluates AST over **all active corpus `doc_ids`** (so `NOT` works accurately over full corpus) using `min` (`AND`), `max` (`OR`), `1 - w` (`NOT`) on $w_{\text{fuzzy}}(t, D) \in [0, 1]$.
  - Returns `total_hits` (docs with `score > 0`) and `top_k` (default `50`), ranked descending.
- **Score X-Ray (`POST /api/search/explain`):**
  - Given `(query, doc_id, model, implicit_op)`:
    - **VSM:** Returns `{ cosine_sim, angle_deg, doc_norm, query_norm, terms: [{ term, tf_doc, df, idf, w_doc, w_query, product, contribution_pct }] }`.
    - **Strict / Fuzzy Boolean:** Returns recursive `ExplainNode`: `{ node_type: "AND"|"OR"|"NOT"|"TERM", label, raw_term?, normalized_term?, value: float, in_vocab?: bool, children: ExplainNode[] }`.

### 5.5 Ch. 4 Evaluation (`evaluation.py`)
- **Cranfield `qrels`:** Strictly `relevance > 0` as relevant set $P$ (excludes `-1`).
- **Per-rank metrics** for ordered list $R_{1..k}$:
  $$\text{Precision}@k = \frac{|P \cap R_{1..k}|}{k}, \quad \text{Recall}@k = \frac{|P \cap R_{1..k}|}{|P|}, \quad \text{Noise}@k = 1 - \text{Precision}@k, \quad \text{Silence}@k = 1 - \text{Recall}@k$$
- **11-point interpolated P–R:** $r \in \{0.0, 0.1, \dots, 1.0\}$, $P_{\text{interp}}(r) = \max \{ P@k : R@k \ge r \}$ (or `0.0` beyond max recall reached).
- **Live *Pertinence Utilisateur* Judge (`POST /api/evaluate/single`):** Accepts either a Cranfield `query_id` OR `(query_text, model, implicit_op, relevant_doc_ids, total_relevant_override?)` so users can evaluate live CineSeek queries interactively and export **CSV** and **300-DPI PNG** figures.

---

## 6. API Contract (`/api/*`)

| Method & Path | Purpose | Key Input / Output |
|---|---|---|
| `GET /api/corpora` | List corpora (`cineseek`, `cranfield`, `td_revision`, `custom`), active ID, stats & facets (`years`, `genres`) | `{ active_id, corpora, facets }` |
| `POST /api/corpora/select` | Switch active corpus & rebuild index | `{ corpus_id, config? }` $\rightarrow$ index stats + facets |
| `POST /api/corpora/upload` | Upload multiple `.txt` files as `custom` corpus | `multipart/form-data` (`files[]`) $\rightarrow$ `{ doc_count, vocab_size }` |
| `GET /api/corpora/doc/{doc_id}` | Full document details + metadata + indexed weights | `{ doc_id, title, year, genres, text, weights }` |
| `GET /api/corpora/demo-queries` | Return preloaded CineSeek demo queries | `[{ label, query, recommended_model }]` |
| `POST /api/index/rebuild` | Re-index active corpus with updated Ch. 2 settings | `IndexConfig` $\rightarrow$ `{ doc_count, vocab_size, build_ms, config }` |
| `POST /api/index/trace` | Run Ch. 2 pipeline step-by-step on arbitrary text | `{ text }` $\rightarrow$ `{ raw_tokens, after_stopwords, normalized, tf_map }` |
| `GET /api/index/terms` | Search/paginate inverted index dictionary | `?q=&limit=50&offset=0` $\rightarrow$ `{ total_terms, items }` |
| `GET /api/index/terms/{term}` | Full postings `(doc_id, tf, tfidf, fuzzy_weight)` for one term | `{ term, df, idf, postings }` |
| `GET /api/index/matrix` | Document–Term Matrix (`0/1`, `tf`, `tfidf`) when $|C| \le 25$ | `{ doc_ids, terms, presence, tf, tfidf }` (400 if $|C| > 25$) |
| `POST /api/search` | Search active corpus across 1 or all 3 models with metadata filters & `implicit_op` | `{ query, model, implicit_op, filters?, top_k }` $\rightarrow$ `{ ast_repr, warnings, results_by_model }` |
| `POST /api/search/explain` | Compute VSM term breakdown or Boolean/Fuzzy AST `ExplainNode` tree for 1 doc | `{ query, doc_id, model, implicit_op }` $\rightarrow$ `{ model, score, vsm_detail?, ast_tree? }` |
| `GET /api/evaluate/queries` | List Cranfield queries (`|P| > 0`) | `[{ query_id, text, relevant_count }]` |
| `POST /api/evaluate/single` | Single-query Ch. 4 evaluation (Cranfield OR live custom judgment) | `{ query_id?, query_text?, model, implicit_op, top_k, relevant_doc_ids? }` $\rightarrow$ `{ ranks, raw_curve, interpolated_11pt, summary }` |
| `POST /api/evaluate/batch` | Multi-query Mean 11-pt P–R comparison (`models` or `normalizers`, defaults `implicit_op="OR"`) | `{ mode, query_limit?, implicit_op? }` $\rightarrow$ `{ series }` |
| `POST /api/evaluate/export/csv` | Export evaluation ranks + 11-pt P–R as `.csv` | `text/csv` attachment |
| `POST /api/evaluate/export/png` | Export 300-DPI Matplotlib P–R curve as `.png` | `image/png` attachment |

---

## 7. Frontend UI Tabs & Signature Features

Persistent header: **CineSeek** identity, **Corpus switcher** (`CineSeek` | `Cranfield` | `TD Revision` | `Custom .txt`), **Ch. 2 Pipeline Controls** (`Stopwords`, `Max DF %`, `Normalization: None | Porter | Lemma`), and live stats (`|C|`, vocab size, build ms).

1. **Tab 1 — Search & Models (`SearchTab.tsx`):**
   - Query bar + curated CineSeek demo chips + `Implicit Operator: AND / OR` toggle + **Metadata Filters** (Year range slider/inputs, Genre multiselect).
   - **Side-by-Side 3-Model View** (or single-model focus) explicitly labeling Strict Boolean as **Unranked** and VSM / Fuzzy as **Ranked**.
   - **Signature Feature #1 — Live Cosine Angle Visualizer (`CosineAnglePlot.tsx`):** 2D radial SVG plot placing $\vec{q}$ at $0^\circ$ and top 5–8 VSM results at $\theta = \arccos(\text{SIM}(d, q))$ with hover tooltips & rank badges.
   - **Signature Feature #2 — Interactive AST & Score X-Ray Drawer (`ExplainDrawer.tsx`):** Opens on clicking **Explain Score** on any card—displays VSM term-contribution table + bars OR color-coded Fuzzy/Boolean operator tree (`min`/`max`/`1-w`).
2. **Tab 2 — Indexing & Inverted Index Lab (`IndexTab.tsx`):**
   - Live 5-step Ch. 2 Pipeline Stepper on any input text or selected corpus doc.
   - Searchable Inverted Index Explorer + postings inspector (`doc_id`, `tf`, `tfidf`, `fuzzy_weight`).
   - Conditional **Small-Corpus Document–Term Matrix** (`Presence 0/1` | `TF` | `TF-IDF`) rendered automatically when $|C| \le 25$.
3. **Tab 3 — Evaluation Lab (`EvaluateTab.tsx`):**
   - **Cranfield Benchmark Mode:** Single-query selector + 225-query batch comparison across models and normalizers.
   - **Signature Feature #3 — Live *Pertinence Utilisateur* Judge:** Run any query on CineSeek, toggle Relevant / Not Relevant on returned movies, and watch Precision, Recall, Noise, Silence, raw P–R, and 11-pt interpolated P–R curves update live.
   - **Export CSV** & **Export 300-DPI PNG** buttons for the report.

---

## 8. Left to the Builder

- Visual polish, light workbench palette, typography, and responsive layout (`impeccable` / `antislop-ui`).
- Optional in-memory caching of Cranfield batch evaluation curves per `(corpus_id, config)` tuple.

---

## 9. Verification Plan (`pytest`)

1. **`test_revision_ex3.py`:** Index `td_revision` with `normalization="none"`, `use_stopwords=True` (or custom stoplist matching Ex. 3), assert exact `tf`, `idf == 0.0` for `databases` and `image`, `idf = log10(4/1)` for `huge`/`permanently`, `idf = log10(4/3)` for `store`, exact `TF-IDF` weights, and inverted index postings.
2. **`test_td4_eval.py`:** Verify exact per-rank Precision/Recall/Noise/Silence and 11-point interpolated P–R values on `td4.pdf` Exercises 1 & 2 (System A vs System B).
3. **`test_query_parser.py`:** Verify `NOT` > `AND` > `OR` precedence, parentheses, `implicit_op` (`AND` vs `OR`), stopword AST pruning (`AND`/`OR`/`NOT` simplification + warnings), non-stopword OOV `0.0` handling, full-corpus `NOT` evaluation, and Fuzzy weights/scores in $[0, 1]$.
4. **`test_api.py`:** Verify `cineseek` startup load, Year/Genre filtering, `/api/search` & `/api/search/explain`, `/api/index/matrix` (200 on `td_revision`, 400 on `cineseek`), `/api/evaluate/single` & `/api/evaluate/export/png`, and `/api/corpora/upload`.
