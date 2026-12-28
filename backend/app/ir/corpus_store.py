"""In-memory registry of loaded corpora, active IndexConfig, and InvertedIndex."""

from __future__ import annotations

from collections import OrderedDict
from dataclasses import dataclass, field
import json
from pathlib import Path
from time import perf_counter

from backend.app.ir.indexer import DocumentRecord, InvertedIndex, build_index
from backend.app.ir.preprocessing import IndexConfig, flush_pos_cache

PROJECT_ROOT = Path(__file__).resolve().parents[3]
DATA_DIR = PROJECT_ROOT / "data"
USER_ADDED_PATH = DATA_DIR / "cineseek" / "user_added.json"


class DuplicateFilmError(ValueError):
    """Raised when an imported IMDb film already exists in CineSeek."""


@dataclass
class CorpusBundle:
    corpus_id: str
    name: str
    docs: list[DocumentRecord]
    queries: list[dict] = field(default_factory=list)
    qrels: dict[str, list[str]] = field(default_factory=dict)


class CorpusStore:
    def __init__(self) -> None:
        self.corpora: dict[str, CorpusBundle] = {}
        self.demo_queries: list[dict] = []
        self.active_id: str = "cineseek"
        self.config: IndexConfig = IndexConfig(use_stopwords=True, normalization="porter")
        self.index: InvertedIndex | None = None
        self.batch_cache: dict[tuple, list] = {}
        self._index_cache: OrderedDict[tuple[str, bool, float | None, str], InvertedIndex] = (
            OrderedDict()
        )
        self._max_index_cache: int = 16
        self._loaded: bool = False

    def load_initial(self) -> None:
        if self._loaded:
            return
        self._load_disk_corpora()
        default_id = "cineseek" if "cineseek" in self.corpora else next(iter(self.corpora))
        self.select_corpus(default_id, self.config)
        self._loaded = True

    def _load_disk_corpora(self) -> None:
        cine_dir = DATA_DIR / "cineseek"
        if (cine_dir / "docs.json").exists():
            cine_docs = [
                DocumentRecord(**row)
                for row in json.loads((cine_dir / "docs.json").read_text(encoding="utf-8"))
            ]
            if USER_ADDED_PATH.exists():
                extra_rows = json.loads(USER_ADDED_PATH.read_text(encoding="utf-8"))
                seen_ids = {d.doc_id for d in cine_docs}
                for row in extra_rows:
                    rec = DocumentRecord(**row)
                    if rec.doc_id not in seen_ids:
                        cine_docs.append(rec)
                        seen_ids.add(rec.doc_id)
            self.corpora["cineseek"] = CorpusBundle(
                corpus_id="cineseek",
                name="CineSeek English Movie Plots",
                docs=cine_docs,
            )
            if (cine_dir / "demo_queries.json").exists():
                self.demo_queries = json.loads(
                    (cine_dir / "demo_queries.json").read_text(encoding="utf-8")
                )

        cran_dir = DATA_DIR / "cranfield"
        if (cran_dir / "docs.json").exists():
            cran_docs = [
                DocumentRecord(**row)
                for row in json.loads((cran_dir / "docs.json").read_text(encoding="utf-8"))
            ]
            cran_queries = (
                json.loads((cran_dir / "queries.json").read_text(encoding="utf-8"))
                if (cran_dir / "queries.json").exists()
                else []
            )
            cran_qrels = (
                json.loads((cran_dir / "qrels.json").read_text(encoding="utf-8"))
                if (cran_dir / "qrels.json").exists()
                else {}
            )
            self.corpora["cranfield"] = CorpusBundle(
                corpus_id="cranfield",
                name="Cranfield IR Benchmark",
                docs=cran_docs,
                queries=cran_queries,
                qrels=cran_qrels,
            )

        td_dir = DATA_DIR / "td_revision"
        if (td_dir / "docs.json").exists():
            td_docs = [
                DocumentRecord(**row)
                for row in json.loads((td_dir / "docs.json").read_text(encoding="utf-8"))
            ]
            self.corpora["td_revision"] = CorpusBundle(
                corpus_id="td_revision",
                name="TD Revision (Ex. 3)",
                docs=td_docs,
            )

    def ensure_loaded(self) -> None:
        if not self._loaded:
            self.load_initial()

    def get_active_bundle(self) -> CorpusBundle:
        self.ensure_loaded()
        return self.corpora[self.active_id]

    def get_active_index(self) -> InvertedIndex:
        self.ensure_loaded()
        assert self.index is not None
        return self.index

    def _cache_key(
        self, corpus_id: str, config: IndexConfig
    ) -> tuple[str, bool, float | None, str]:
        return (corpus_id, config.use_stopwords, config.max_df_ratio, config.normalization)

    def _invalidate_corpus(self, corpus_id: str) -> None:
        stale_keys = [k for k in self._index_cache if k[0] == corpus_id]
        for k in stale_keys:
            self._index_cache.pop(k, None)

    def _get_or_build_index(self, corpus_id: str, config: IndexConfig) -> InvertedIndex:
        t0 = perf_counter()
        key = self._cache_key(corpus_id, config)
        cached = self._index_cache.get(key)
        if cached is not None:
            self._index_cache.move_to_end(key)
            cached.build_ms = round((perf_counter() - t0) * 1000, 2)
            return cached
        idx = build_index(self.corpora[corpus_id].docs, config)
        if config.normalization == "lemmatize":
            flush_pos_cache()
        self._index_cache[key] = idx
        while len(self._index_cache) > self._max_index_cache:
            self._index_cache.popitem(last=False)
        return idx

    def select_corpus(self, corpus_id: str, config: IndexConfig | None = None) -> InvertedIndex:
        if corpus_id not in self.corpora:
            raise KeyError(f"Unknown corpus '{corpus_id}'.")
        self.active_id = corpus_id
        if config is not None:
            self.config = config
        self.index = self._get_or_build_index(corpus_id, self.config)
        return self.index

    def rebuild(self, config: IndexConfig) -> InvertedIndex:
        self.ensure_loaded()
        self.config = config
        self.index = self._get_or_build_index(self.active_id, self.config)
        return self.index

    def set_custom_corpus(self, docs: list[DocumentRecord]) -> InvertedIndex:
        self.ensure_loaded()
        self.corpora["custom"] = CorpusBundle(
            corpus_id="custom",
            name="Custom Uploaded Corpus (.txt)",
            docs=docs,
        )
        self._invalidate_corpus("custom")
        return self.select_corpus("custom", self.config)

    def add_cineseek_film(self, doc: DocumentRecord) -> InvertedIndex:
        self.ensure_loaded()
        bundle = self.corpora.get("cineseek")
        if bundle is None:
            raise KeyError("CineSeek corpus is not loaded.")

        norm_title = doc.title.strip().lower()
        for existing in bundle.docs:
            if existing.doc_id.lower() == doc.doc_id.lower():
                raise DuplicateFilmError(
                    f"Film with IMDb ID '{doc.doc_id}' is already in CineSeek."
                )
            if (
                existing.title.strip().lower() == norm_title
                and existing.year == doc.year
            ):
                raise DuplicateFilmError(
                    f"Film '{doc.title}' ({doc.year}) is already in CineSeek."
                )

        bundle.docs.append(doc)
        user_rows: list[dict] = []
        if USER_ADDED_PATH.exists():
            user_rows = json.loads(USER_ADDED_PATH.read_text(encoding="utf-8"))
        user_rows.append(doc.model_dump())
        USER_ADDED_PATH.parent.mkdir(parents=True, exist_ok=True)
        USER_ADDED_PATH.write_text(
            json.dumps(user_rows, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        self._invalidate_corpus("cineseek")
        return self.select_corpus("cineseek", self.config)

    def get_facets(self) -> dict:
        bundle = self.get_active_bundle()
        years = [d.year for d in bundle.docs if d.year is not None]
        genres = sorted({g for d in bundle.docs for g in d.genres})
        return {
            "year_min": min(years) if years else None,
            "year_max": max(years) if years else None,
            "genres": genres,
        }


store = CorpusStore()
