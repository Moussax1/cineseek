# Graph Report - Indexation project  (2026-12-18)

## Corpus Check
- 53 files · ~505,508 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 2, .tsbuildinfo 1, .lock 1)

## Summary
- 439 nodes · 1209 edges · 18 communities (14 shown, 4 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 66 edges (avg confidence: 0.95)
- Token cost: 20,554 input · 2,700 output

## Community Hubs (Navigation)
- ir.ts
- Evaluation & Metrics API
- App.tsx
- Corpus Store & Indexing
- Boolean Query Parser
- Frontend Package Dependencies
- Text Preprocessing Pipeline
- evaluation.py
- TypeScript Compiler Config
- imdb_importer.py
- Design Docs & Specs
- SearchTab.tsx
- Project Metadata
- EvaluateTab.tsx
- ExplainDrawer.tsx

## God Nodes (most connected - your core abstractions)
1. `IndexConfig` - 47 edges
2. `build_index()` - 25 edges
3. `run_search()` - 24 edges
4. `InvertedIndex` - 22 edges
5. `DocumentRecord` - 21 edges
6. `parse_query()` - 20 edges
7. `preprocess_text()` - 16 edges
8. `compilerOptions` - 16 edges
9. `fetch_imdb_film()` - 14 edges
10. `CorpusStore` - 13 edges

## Surprising Connections (you probably didn't know these)
- `CineSeek IR Workbench` --implements--> `Techniques d’indexation et de référencement DS`  [INFERRED]
  docs/superpowers/specs/2026-12-17-mini-ir-system-design.md → overall.md
- `IndexTabProps` --references--> `IndexConfig`  [EXTRACTED]
  frontend/src/tabs/IndexTab.tsx → frontend/src/types/ir.ts
- `EvaluateTabProps` --references--> `IndexConfig`  [EXTRACTED]
  frontend/src/tabs/EvaluateTab.tsx → frontend/src/types/ir.ts
- `evaluate_batch()` --uses--> `BatchEvalRequest`  [INFERRED]
  backend/app/api/evaluate.py → backend/app/schemas.py
- `CorporaListResponse` --uses--> `IndexConfig`  [INFERRED]
  backend/app/schemas.py → backend/app/ir/preprocessing.py

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Information Retrieval Core Logic** — backend_app_ir_preprocessing, backend_app_ir_indexer, backend_app_ir_query_parser, backend_app_ir_models, backend_app_ir_evaluation [INFERRED 1.00]
- **Supported IR Corpora** — data_cineseek_docs, data_cranfield_docs, data_td_revision_docs [INFERRED 1.00]

## Communities (18 total, 4 thin omitted)

### Community 0 - "ir.ts"
Cohesion: 0.13
Nodes (23): api, postJson(), requestJson(), ImdbImportModalProps, SOURCE_LABEL, IndexTabProps, BatchEvalResponse, CorporaListResponse (+15 more)

### Community 1 - "Evaluation & Metrics API"
Cohesion: 0.08
Nodes (36): add_imdb_film(), _build_corpora_list(), get_demo_queries(), get_document(), list_corpora(), select_corpus(), upload_custom_corpus(), get_document_term_matrix() (+28 more)

### Community 2 - "App.tsx"
Cohesion: 0.15
Nodes (10): App(), ImdbImportModal(), ActiveTab, TopBar(), TopBarProps, IndexTab(), CorpusSummary, IndexConfig (+2 more)

### Community 3 - "Corpus Store & Indexing"
Cohesion: 0.11
Nodes (24): CorpusBundle, CorpusStore, DuplicateFilmError, build_index(), build_matrix(), DocumentRecord, InvertedIndex, TermEntry (+16 more)

### Community 4 - "Boolean Query Parser"
Cohesion: 0.11
Nodes (39): explain(), _build_explain_tree(), _eval_boolean_ast(), _eval_fuzzy_ast(), explain_document(), ExplainNode, ExplainResponse, _make_snippet() (+31 more)

### Community 5 - "Frontend Package Dependencies"
Cohesion: 0.08
Nodes (30): dependencies, lucide-react@^0.468.0, react@^18.3.1, react-dom@^18.3.1, recharts@^2.15.0, devDependencies, tailwindcss@^4.0.0, @tailwindcss/vite@^4.0.0 (+22 more)

### Community 6 - "Text Preprocessing Pipeline"
Cohesion: 0.17
Nodes (16): get_stopwords(), _lemmatize_cached(), _lemmatize_tokens(), PipelineTrace, preprocess_query_term(), preprocess_text(), _stem_cached(), _to_wordnet_pos() (+8 more)

### Community 8 - "evaluation.py"
Cohesion: 0.15
Nodes (23): evaluate_batch(), evaluate_single(), export_csv(), export_png(), list_eval_queries(), BatchSeries, compute_eval_from_ranked_docs(), evaluate_batch_models() (+15 more)

### Community 9 - "TypeScript Compiler Config"
Cohesion: 0.11
Nodes (17): compilerOptions, allowImportingTsExtensions, isolatedModules, jsx, lib, module, moduleDetection, moduleResolution (+9 more)

### Community 10 - "imdb_importer.py"
Cohesion: 0.10
Nodes (24): preview_imdb_film(), _clean_text(), _extract_genres(), _extract_wiki_plot(), _extract_year(), fetch_imdb_film(), _fetch_imdb_jsonld(), _fetch_wikidata_wikipedia() (+16 more)

### Community 11 - "Design Docs & Specs"
Cohesion: 0.33
Nodes (6): CineSeek Corpus, Cranfield Corpus, TD Revision Corpus, CineSeek Implementation Plan, CineSeek IR Workbench, Techniques d’indexation et de référencement DS

### Community 13 - "SearchTab.tsx"
Cohesion: 0.15
Nodes (14): CosineAnglePlot(), CosineAnglePlotProps, renderHighlightedSnippet(), ResultCard(), ResultCardProps, MODEL_META, SearchTab(), SearchTabProps (+6 more)

### Community 16 - "EvaluateTab.tsx"
Cohesion: 0.14
Nodes (13): LINE_COLORS, PRChart(), PRChartProps, EvalMode, EvaluateTab(), runLiveJudge(), toggleDocJudgment(), EvaluateTabProps (+5 more)

### Community 17 - "ExplainDrawer.tsx"
Cohesion: 0.38
Nodes (6): ExplainDrawer(), ExplainDrawerProps, NODE_STYLE, TreeBranch(), ExplainNode, ExplainResponse

## Knowledge Gaps
- **6 isolated node(s):** `cineseek`, `CineSeek Corpus`, `Cranfield Corpus`, `TD Revision Corpus`, `CineSeek Implementation Plan` (+1 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 104 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **4 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `IndexConfig` connect `Boolean Query Parser` to `evaluation.py`, `Evaluation & Metrics API`, `Corpus Store & Indexing`, `Text Preprocessing Pipeline`?**
  _High betweenness centrality (0.066) - this node is a cross-community bridge._
- **Are the 9 inferred relationships involving `IndexConfig` (e.g. with `rebuild_index()` and `CorpusStore`) actually correct?**
  _`IndexConfig` has 9 INFERRED edges - model-reasoned connections that need verification._
- **What connects `cineseek`, `CineSeek Corpus`, `Cranfield Corpus` to the rest of the system?**
  _6 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `ir.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.1349206349206349 - nodes in this community are weakly interconnected._
- **Why does `DocumentRecord` connect `Corpus Store & Indexing` to `evaluation.py`, `Evaluation & Metrics API`, `Boolean Query Parser`?**
  _High betweenness centrality (0.019) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `InvertedIndex` (e.g. with `evaluate_batch_models()` and `IndexConfig`) actually correct?**
  _`InvertedIndex` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `Evaluation & Metrics API` be split into smaller, more focused modules?**
  _Cohesion score 0.07831677381648158 - nodes in this community are weakly interconnected._