"""One-time offline preparation for CineSeek, Cranfield, TD Revision, and NLTK data."""

from __future__ import annotations

import ast
import csv
import io
import json
from pathlib import Path
import re
import sys
import tempfile

import httpx
import ir_datasets
import nltk
import pyarrow.parquet as pq

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = PROJECT_ROOT / "data"

WIKI_MOVIE_PLOTS_URL = (
    "https://raw.githubusercontent.com/kiq005/movie-recommendation/"
    "master/src/dataset/wiki_movie_plots_deduped.csv"
)
HF_PLOTS_API_URL = "https://huggingface.co/api/datasets/Jgmorenof/PLOTS/parquet"
HF_WIKIMOVIES_PARQUET_URL = (
    "https://huggingface.co/api/datasets/yashassnadig/wikimovies/parquet/default/train/0.parquet"
)
MAX_PARQUET_BYTES = 250 * 1024 * 1024

ALLOWED_ORIGINS = {"american", "british", "canadian", "australian"}

CLASSIC_ICONIC_TITLES = {
    "titanic",
    "inception",
    "interstellar",
    "the matrix",
    "predestination",
    "jurassic park",
    "back to the future",
    "primer",
    "alien",
    "wall-e",
    "blade runner",
}

MODERN_ICONIC_TITLES = {
    "dune",
    "dune: part two",
    "oppenheimer",
    "everything everywhere all at once",
    "spider-man: no way home",
    "spider-man: into the spider-verse",
    "spider-man: across the spider-verse",
    "tenet",
    "avatar: the way of water",
    "barbie",
    "parasite",
}

STANDARD_GENRES: tuple[tuple[str, str], ...] = (
    ("science fiction", "Science Fiction"),
    ("sci-fi", "Science Fiction"),
    ("action", "Action"),
    ("drama", "Drama"),
    ("comedy", "Comedy"),
    ("thriller", "Thriller"),
    ("horror", "Horror"),
    ("adventure", "Adventure"),
    ("animation", "Animation"),
    ("animated", "Animation"),
    ("crime", "Crime"),
    ("romance", "Romance"),
    ("romantic", "Romance"),
    ("fantasy", "Fantasy"),
    ("biography", "Biography"),
    ("biographical", "Biography"),
    ("mystery", "Mystery"),
    ("war", "War"),
    ("musical", "Musical"),
    ("documentary", "Documentary"),
)

_LEAD_INTRO_RE = re.compile(
    r"\bis\s+a\s+\d{4}\b.{0,80}\bfilm\s+directed\s+by\b",
    re.IGNORECASE,
)
_YEAR_RE = re.compile(r"\b(19\d{2}|20\d{2})\b")
_GENRE_SPLIT_RE = re.compile(r"[,/;|]+")
_REF_RE = re.compile(r"\[\d+\]")

_GENRE_ALIASES = {
    "sci-fi": "Science Fiction",
    "scifi": "Science Fiction",
    "science fiction": "Science Fiction",
    "rom-com": "Romantic Comedy",
    "romcom": "Romantic Comedy",
    "biopic": "Biography",
}

DEMO_QUERIES = [
    {"label": "Time Travel Paradox", "query": "time travel AND paradox", "recommended_model": "vsm"},
    {"label": "Robot Stranded Planet", "query": "robot stranded planet", "recommended_model": "vsm"},
    {"label": "Bank Heist (No Comedy)", "query": "heist AND bank NOT comedy", "recommended_model": "fuzzy"},
    {"label": "Alien Invasion Earth", "query": "alien invasion earth", "recommended_model": "vsm"},
    {"label": "Detective Murder Mystery", "query": "detective murder mystery", "recommended_model": "vsm"},
    {"label": "Dream or Memory (No Horror)", "query": "dream OR memory NOT horror", "recommended_model": "fuzzy"},
    {"label": "AI in Space", "query": "artificial intelligence space", "recommended_model": "vsm"},
]


def _write_json(path: Path, payload: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")


def build_td_revision(out_dir: Path) -> int:
    docs = [
        {"doc_id": "D1", "title": "Document D1", "text": "image databases can get huge"},
        {"doc_id": "D2", "title": "Document D2", "text": "most image databases store image permanently"},
        {"doc_id": "D3", "title": "Document D3", "text": "image databases store image baby"},
        {
            "doc_id": "D4",
            "title": "Document D4",
            "text": "image databases store image databases store image image databases store image",
        },
    ]
    _write_json(out_dir / "docs.json", docs)
    return len(docs)


def build_cranfield(out_dir: Path) -> tuple[int, int, int]:
    dataset = ir_datasets.load("cranfield")
    docs = [
        {
            "doc_id": str(doc.doc_id),
            "title": (doc.title or f"Cranfield Doc {doc.doc_id}").strip(),
            "author": (doc.author or "").strip(),
            "text": (doc.text or "").strip(),
        }
        for doc in dataset.docs_iter()
    ]
    queries = [
        {"query_id": str(q.query_id), "text": (q.text or "").strip()}
        for q in dataset.queries_iter()
    ]
    qrels: dict[str, list[str]] = {}
    for qrel in dataset.qrels_iter():
        if int(qrel.relevance) > 0:
            qrels.setdefault(str(qrel.query_id), []).append(str(qrel.doc_id))

    _write_json(out_dir / "docs.json", docs)
    _write_json(out_dir / "queries.json", queries)
    _write_json(out_dir / "qrels.json", qrels)
    total_qrel_links = sum(len(v) for v in qrels.values())
    return len(docs), len(queries), total_qrel_links


def _parse_genres(raw: str) -> list[str]:
    text = (raw or "").strip()
    if not text or text.lower() == "unknown":
        return []
    genres: list[str] = []
    seen: set[str] = set()
    for part in _GENRE_SPLIT_RE.split(text):
        cleaned = re.sub(r"\s+", " ", part).strip()
        if not cleaned or cleaned.lower() == "unknown":
            continue
        mapped = _GENRE_ALIASES.get(cleaned.lower(), cleaned.title())
        key = mapped.lower()
        if key not in seen:
            seen.add(key)
            genres.append(mapped)
    return genres


def _extract_standard_genres(text: str) -> list[str]:
    low = (text or "").lower()
    genres: list[str] = []
    seen: set[str] = set()
    for kw, label in STANDARD_GENRES:
        if re.search(rf"\b{re.escape(kw)}\b", low) and label not in seen:
            seen.add(label)
            genres.append(label)
            if len(genres) >= 4:
                break
    return genres or ["Film"]


def _parse_year(val: object) -> int | None:
    if val is None:
        return None
    if isinstance(val, int):
        return val
    m = _YEAR_RE.search(str(val))
    return int(m.group(1)) if m else None


def _clean_text(text: str) -> str:
    cleaned = _REF_RE.sub("", text or "")
    return re.sub(r"\s+", " ", cleaned).strip()


def _fetch_classic_plots() -> list[dict]:
    by_title: dict[str, dict] = {}
    required_cols = {"Title", "Release Year", "Origin/Ethnicity", "Genre", "Plot"}

    with httpx.Client(timeout=60.0, follow_redirects=True) as client:
        resp = client.get(WIKI_MOVIE_PLOTS_URL)
        resp.raise_for_status()

    reader = csv.DictReader(io.StringIO(resp.text))
    if not reader.fieldnames or not required_cols.issubset(set(reader.fieldnames)):
        raise ValueError(
            f"Unexpected CSV columns in {WIKI_MOVIE_PLOTS_URL}: {reader.fieldnames}"
        )

    for row in reader:
        origin = (row.get("Origin/Ethnicity") or "").strip().lower()
        if origin not in ALLOWED_ORIGINS:
            continue

        year = _parse_year(row.get("Release Year"))
        if year is None or not (1980 <= year <= 2017):
            continue

        title = _clean_text(row.get("Title") or "")
        if not title:
            continue

        genres = _parse_genres(row.get("Genre") or "")
        if not genres:
            continue

        plot = _clean_text(row.get("Plot") or "")
        words = plot.split()
        if len(words) < 150:
            continue
        if _LEAD_INTRO_RE.search(plot[:220]):
            continue
        if "television series" in plot.lower()[:120]:
            continue

        cast = (row.get("Cast") or "").strip()
        key = title.lower()
        word_count = len(words)
        candidate = {
            "title": title,
            "year": year,
            "genres": genres,
            "text": plot,
            "_word_count": word_count,
            "_iconic": key in CLASSIC_ICONIC_TITLES,
            "_rank_score": (
                min(word_count, 750)
                + (20 if cast and cast.lower() != "unknown" else 0)
                + (year - 1980) * 1.2
            ),
        }

        prev = by_title.get(key)
        if prev is None or word_count > prev["_word_count"]:
            by_title[key] = candidate

    candidates = list(by_title.values())
    candidates.sort(key=lambda item: (item["_iconic"], item["_rank_score"]), reverse=True)
    return candidates


def _download_to_temp_parquet(url: str) -> Path:
    tmp = tempfile.NamedTemporaryFile(suffix=".parquet", delete=False)
    tmp_path = Path(tmp.name)
    try:
        with httpx.stream("GET", url, timeout=180.0, follow_redirects=True) as resp:
            resp.raise_for_status()
            for chunk in resp.iter_bytes(chunk_size=1024 * 1024):
                tmp.write(chunk)
        tmp.close()
        return tmp_path
    except Exception:
        tmp.close()
        tmp_path.unlink(missing_ok=True)
        raise


def _parse_info_paragraphs(raw_info: object) -> list[str]:
    if raw_info is None:
        return []
    if isinstance(raw_info, list):
        return [str(p).strip() for p in raw_info if p and str(p).strip()]
    if isinstance(raw_info, str):
        s = raw_info.strip()
        if not s:
            return []
        if s.startswith("["):
            for loader in (json.loads, ast.literal_eval):
                try:
                    parsed = loader(s)
                    if isinstance(parsed, list):
                        return [str(p).strip() for p in parsed if p and str(p).strip()]
                except Exception:
                    continue
        return [s]
    return [str(raw_info).strip()]


def _is_english_table(table_data_raw: object) -> bool:
    if not table_data_raw:
        return True
    s = str(table_data_raw)
    if '"Language"' not in s and "'Language'" not in s:
        return True
    m = re.search(r'["\']Language["\']\s*:\s*([^,}]+)', s, re.IGNORECASE)
    if not m:
        return True
    lang_val = m.group(1).lower()
    if "english" in lang_val:
        return True
    return False


def _fetch_modern_plots_from_hf() -> list[dict]:
    """Load 2018-2026 English plots from Jgmorenof/PLOTS, falling back to wikimovies."""
    by_title: dict[str, dict] = {}
    chosen_source = "wikimovies"
    parquet_url = HF_WIKIMOVIES_PARQUET_URL

    with httpx.Client(timeout=20.0, follow_redirects=True) as client:
        try:
            meta = client.get(HF_PLOTS_API_URL).json()
            plots_urls = (meta.get("plots") or {}).get("all") or []
            if plots_urls:
                head = client.head(plots_urls[0])
                size = int(head.headers.get("content-length") or "0")
                if head.status_code == 200 and 0 < size <= MAX_PARQUET_BYTES:
                    parquet_url = plots_urls[0]
                    chosen_source = "plots"
                else:
                    print(
                        f"hf: Jgmorenof/PLOTS plots parquet size={size / (1024 * 1024):.1f}MB "
                        f"(>250MB limit), falling back to yashassnadig/wikimovies"
                    )
        except Exception as exc:
            print(f"hf: Jgmorenof/PLOTS probe failed ({exc}), falling back to yashassnadig/wikimovies")

    tmp_path = _download_to_temp_parquet(parquet_url)
    try:
        if chosen_source == "plots":
            table = pq.read_table(
                tmp_path,
                columns=["lang", "title", "year", "wikidata_description", "text"],
            )
            for row in table.to_pylist():
                if (row.get("lang") or "").strip().lower() != "en":
                    continue
                year = _parse_year(row.get("year"))
                if year is None or not (2018 <= year <= 2026):
                    continue
                title = _clean_text(str(row.get("title") or ""))
                if not title:
                    continue
                text = _clean_text(str(row.get("text") or ""))
                words = text.split()
                if len(words) < 150:
                    continue
                desc = str(row.get("wikidata_description") or "")
                genres = _extract_standard_genres(desc)
                key = title.lower()
                word_count = len(words)
                candidate = {
                    "title": title,
                    "year": year,
                    "genres": genres,
                    "text": text,
                    "_word_count": word_count,
                    "_iconic": key in MODERN_ICONIC_TITLES,
                    "_rank_score": min(word_count, 750) + (year - 2018) * 6.0,
                }
                prev = by_title.get(key)
                if prev is None or word_count > prev["_word_count"]:
                    by_title[key] = candidate
        else:
            table = pq.read_table(
                tmp_path,
                columns=["title", "year", "table_data", "info"],
            )
            for row in table.to_pylist():
                year = _parse_year(row.get("year"))
                if year is None or not (2018 <= year <= 2026):
                    continue
                title = _clean_text(str(row.get("title") or ""))
                if not title:
                    continue
                if re.search(r"\b(season|episode|tv series)\b", title, re.IGNORECASE):
                    continue
                table_data = row.get("table_data")
                if not _is_english_table(table_data):
                    continue
                paragraphs = _parse_info_paragraphs(row.get("info"))
                if not paragraphs:
                    continue
                lead = paragraphs[0]
                if "television series" in lead.lower()[:140]:
                    continue
                # Prefer plot body after Wikipedia's short lead intro when available
                body_parts = paragraphs[1:] if len(paragraphs) > 1 and _LEAD_INTRO_RE.search(lead[:220]) else paragraphs
                text = _clean_text(" ".join(body_parts))
                words = text.split()
                if len(words) < 150:
                    continue
                genres = _extract_standard_genres(f"{lead} {table_data or ''}")
                key = title.lower()
                word_count = len(words)
                candidate = {
                    "title": title,
                    "year": year,
                    "genres": genres,
                    "text": text,
                    "_word_count": word_count,
                    "_iconic": key in MODERN_ICONIC_TITLES,
                    "_rank_score": (
                        min(word_count, 750)
                        + (year - 2018) * 6.0
                        + (15 if genres != ["Film"] else 0)
                    ),
                }
                prev = by_title.get(key)
                if prev is None or word_count > prev["_word_count"]:
                    by_title[key] = candidate
    finally:
        tmp_path.unlink(missing_ok=True)

    candidates = list(by_title.values())
    candidates.sort(key=lambda item: (item["_iconic"], item["_rank_score"]), reverse=True)
    return candidates


def build_cineseek(
    out_dir: Path,
    target_count: int = 5000,
    modern_target: int = 2500,
) -> dict[str, int | float]:
    classic_candidates = _fetch_classic_plots()
    modern_candidates = _fetch_modern_plots_from_hf()

    selected: list[dict] = []
    seen_titles: set[str] = set()

    for item in modern_candidates:
        if len(selected) >= modern_target:
            break
        key = item["title"].lower()
        if key in seen_titles:
            continue
        seen_titles.add(key)
        selected.append(item)

    classic_target = target_count - len(selected)
    classic_added = 0
    for item in classic_candidates:
        if classic_added >= classic_target:
            break
        key = item["title"].lower()
        if key in seen_titles:
            continue
        seen_titles.add(key)
        selected.append(item)
        classic_added += 1

    # Backfill from modern pool if classics fell short
    if len(selected) < target_count:
        for item in modern_candidates:
            if len(selected) >= target_count:
                break
            key = item["title"].lower()
            if key in seen_titles:
                continue
            seen_titles.add(key)
            selected.append(item)

    selected.sort(key=lambda item: (-(item["year"] or 0), item["title"]))

    docs = [
        {
            "doc_id": f"M{idx:04d}",
            "title": item["title"],
            "year": item["year"],
            "genres": item["genres"],
            "text": item["text"],
        }
        for idx, item in enumerate(selected, start=1)
    ]
    _write_json(out_dir / "docs.json", docs)
    _write_json(out_dir / "demo_queries.json", DEMO_QUERIES)

    years = [d["year"] for d in docs if d["year"] is not None]
    modern_count = sum(1 for y in years if 2018 <= y <= 2026)
    avg_words = sum(len(d["text"].split()) for d in docs) / len(docs) if docs else 0.0
    return {
        "total": len(docs),
        "year_min": min(years) if years else 0,
        "year_max": max(years) if years else 0,
        "modern_2018_2026": modern_count,
        "avg_words": round(avg_words, 1),
    }


def download_nltk_data(nltk_dir: Path) -> None:
    nltk_dir.mkdir(parents=True, exist_ok=True)
    packages = [
        "stopwords",
        "wordnet",
        "omw-1.4",
        "averaged_perceptron_tagger_eng",
    ]
    for pkg in packages:
        nltk.download(pkg, download_dir=str(nltk_dir), quiet=True)


def warm_pos_cache() -> None:
    if str(PROJECT_ROOT) not in sys.path:
        sys.path.insert(0, str(PROJECT_ROOT))
    from backend.app.ir.corpus_store import CorpusStore
    from backend.app.ir.preprocessing import IndexConfig

    store = CorpusStore()
    store.load_initial()
    idx = store.rebuild(IndexConfig(normalization="lemmatize"))
    print(f"pos_cache: warmed ({len(idx.docs)} docs, {idx.build_ms:.1f} ms)")


def main() -> None:
    td_count = build_td_revision(DATA_DIR / "td_revision")
    cran_docs, cran_queries, cran_qrels = build_cranfield(DATA_DIR / "cranfield")
    cine_stats = build_cineseek(DATA_DIR / "cineseek")
    download_nltk_data(DATA_DIR / "nltk_data")
    warm_pos_cache()
    print(f"td_revision: {td_count} docs")
    print(f"cranfield: {cran_docs} docs, {cran_queries} queries, {cran_qrels} positive qrels")
    print(
        f"cineseek: {cine_stats['total']} docs "
        f"(years {cine_stats['year_min']}-{cine_stats['year_max']}, "
        f"2018-2026: {cine_stats['modern_2018_2026']}, "
        f"avg_words: {cine_stats['avg_words']})"
    )
    print("nltk_data: ready")


if __name__ == "__main__":
    main()
