"""One-time offline preparation for CineSeek, Cranfield, TD Revision, and NLTK data."""

from __future__ import annotations

import json
from pathlib import Path
import re

import httpx
import ir_datasets
import nltk

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = PROJECT_ROOT / "data"

WIKIPEDIA_DECADE_URLS = [
    "https://raw.githubusercontent.com/prust/wikipedia-movie-data/master/movies-2020s.json",
    "https://raw.githubusercontent.com/prust/wikipedia-movie-data/master/movies-2010s.json",
    "https://raw.githubusercontent.com/prust/wikipedia-movie-data/master/movies-2000s.json",
    "https://raw.githubusercontent.com/prust/wikipedia-movie-data/master/movies-1990s.json",
    "https://raw.githubusercontent.com/prust/wikipedia-movie-data/master/movies-1980s.json",
]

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


def build_cineseek(out_dir: Path, target_count: int = 1800) -> int:
    seen: set[tuple[str, int | None]] = set()
    candidates: list[dict] = []

    with httpx.Client(timeout=30.0, follow_redirects=True) as client:
        for url in WIKIPEDIA_DECADE_URLS:
            resp = client.get(url)
            resp.raise_for_status()
            rows = resp.json()
            for row in rows:
                title = (row.get("title") or "").strip()
                extract = re.sub(r"\s+", " ", (row.get("extract") or "")).strip()
                year = row.get("year")
                genres = [g.strip() for g in (row.get("genres") or []) if isinstance(g, str) and g.strip()]
                cast = row.get("cast") or []

                if not title or not genres or len(extract.split()) <= 80:
                    continue
                if "television series" in extract.lower()[:120]:
                    continue

                key = (title.lower(), year if isinstance(year, int) else None)
                if key in seen:
                    continue
                seen.add(key)

                candidates.append(
                    {
                        "title": title,
                        "year": int(year) if isinstance(year, int) else None,
                        "genres": genres,
                        "text": extract,
                        "_rank_score": len(extract.split()) + len(cast) * 8,
                    }
                )

    candidates.sort(key=lambda item: item["_rank_score"], reverse=True)
    selected = candidates[:target_count]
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
    return len(docs)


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


def main() -> None:
    td_count = build_td_revision(DATA_DIR / "td_revision")
    cran_docs, cran_queries, cran_qrels = build_cranfield(DATA_DIR / "cranfield")
    cine_count = build_cineseek(DATA_DIR / "cineseek")
    download_nltk_data(DATA_DIR / "nltk_data")
    print(f"td_revision: {td_count} docs")
    print(f"cranfield: {cran_docs} docs, {cran_queries} queries, {cran_qrels} positive qrels")
    print(f"cineseek: {cine_count} docs")
    print("nltk_data: ready")


if __name__ == "__main__":
    main()
