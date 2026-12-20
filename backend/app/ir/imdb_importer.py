"""Resilient 2-tier IMDb film fetcher (IMDb JSON-LD + Wikidata P345 / Wikipedia Plot)."""

from __future__ import annotations

import html
import json
import re
from typing import Literal

import httpx
from pydantic import BaseModel

_IMDB_ID_RE = re.compile(r"(?:^|/|title/)(tt\d{7,10})(?:$|[/ ?#])", re.IGNORECASE)
_JSONLD_RE = re.compile(
    r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>(.*?)</script>',
    re.IGNORECASE | re.DOTALL,
)
_WIKI_SECTION_RE = re.compile(r"^==\s*([^=]+?)\s*==\s*$", re.MULTILINE)

_IMDB_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "en-US,en;q=0.9",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
}

_WIKI_HEADERS = {
    "User-Agent": "CineSeek-IR-Workbench/1.0 (https://localhost; academic@sesame.com.tn)",
    "Accept": "application/json",
}


class ImdbFetchError(RuntimeError):
    """Raised when both IMDb and Wikidata/Wikipedia fail to retrieve an English plot."""


class ImdbFilmPreview(BaseModel):
    imdb_id: str
    title: str
    year: int | None = None
    genres: list[str] = []
    text: str
    word_count: int
    source: Literal["imdb", "wikipedia", "imdb+wikipedia"]


def parse_imdb_id(raw: str) -> str:
    cleaned = raw.strip()
    if re.fullmatch(r"tt\d{7,10}", cleaned, re.IGNORECASE):
        return cleaned.lower()
    match = _IMDB_ID_RE.search(cleaned)
    if not match:
        raise ValueError(
            "Invalid IMDb URL or ID. Expected a URL like https://www.imdb.com/title/tt1375666/ or an ID like tt1375666."
        )
    return match.group(1).lower()


def _clean_text(raw: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(raw)).strip()


def _extract_year(raw: object) -> int | None:
    if isinstance(raw, int):
        return raw
    if isinstance(raw, str):
        m = re.search(r"\b(19\d{2}|20\d{2})\b", raw)
        if m:
            return int(m.group(1))
    return None


def _extract_genres(raw: object) -> list[str]:
    if isinstance(raw, str) and raw.strip():
        return [html.unescape(raw).strip()]
    if isinstance(raw, list):
        return [
            html.unescape(str(g)).strip()
            for g in raw
            if isinstance(g, str) and g.strip()
        ]
    return []


def _fetch_imdb_jsonld(imdb_id: str, client: httpx.Client) -> dict | None:
    url = f"https://www.imdb.com/title/{imdb_id}/"
    try:
        resp = client.get(url, headers=_IMDB_HEADERS, timeout=10.0, follow_redirects=True)
    except httpx.HTTPError:
        return None
    if resp.status_code != 200:
        return None

    for raw_block in _JSONLD_RE.findall(resp.text):
        try:
            data = json.loads(raw_block.strip())
        except json.JSONDecodeError:
            continue
        if isinstance(data, dict) and data.get("name"):
            title = _clean_text(str(data["name"]))
            year = _extract_year(data.get("datePublished"))
            genres = _extract_genres(data.get("genre"))
            desc = _clean_text(str(data.get("description") or ""))
            return {
                "title": title,
                "year": year,
                "genres": genres,
                "text": desc,
            }
    return None


def _extract_wiki_plot(extract: str) -> str:
    matches = list(_WIKI_SECTION_RE.finditer(extract))
    if not matches:
        return _clean_text(extract)

    preferred = ("plot", "plot summary", "synopsis", "premise", "storyline")
    for idx, m in enumerate(matches):
        heading = m.group(1).strip().lower()
        if heading in preferred:
            start = m.end()
            end = matches[idx + 1].start() if idx + 1 < len(matches) else len(extract)
            section = re.sub(r"^===+\s*[^=]+?\s*===+$", "", extract[start:end], flags=re.MULTILINE)
            cleaned = _clean_text(section)
            if cleaned:
                return cleaned

    # Fallback to lead section before first heading
    lead = _clean_text(extract[: matches[0].start()])
    return lead


def _fetch_wikidata_wikipedia(imdb_id: str, client: httpx.Client) -> dict | None:
    try:
        search_resp = client.get(
            "https://www.wikidata.org/w/api.php",
            params={
                "action": "query",
                "list": "search",
                "srsearch": f"haswbstatement:P345={imdb_id}",
                "format": "json",
            },
            headers=_WIKI_HEADERS,
            timeout=12.0,
        )
    except httpx.HTTPError:
        return None
    if search_resp.status_code != 200:
        return None

    try:
        hits = search_resp.json().get("query", {}).get("search", [])
    except ValueError:
        return None
    if not hits:
        return None

    qid = hits[0].get("title")
    if not qid:
        return None

    try:
        ent_resp = client.get(
            "https://www.wikidata.org/w/api.php",
            params={
                "action": "wbgetentities",
                "ids": qid,
                "props": "sitelinks|labels|claims",
                "languages": "en",
                "sitefilter": "enwiki",
                "format": "json",
            },
            headers=_WIKI_HEADERS,
            timeout=12.0,
        )
    except httpx.HTTPError:
        return None
    if ent_resp.status_code != 200:
        return None

    try:
        entity = ent_resp.json().get("entities", {}).get(qid, {})
    except ValueError:
        return None

    article_title = entity.get("sitelinks", {}).get("enwiki", {}).get("title")
    if not article_title:
        return None

    film_label = entity.get("labels", {}).get("en", {}).get("value") or ""
    claims = entity.get("claims", {})

    years: list[int] = []
    for prop in ("P577", "P580"):
        for cl in claims.get(prop, []):
            raw_time = (
                cl.get("mainsnak", {}).get("datavalue", {}).get("value", {}).get("time")
            )
            yr = _extract_year(raw_time)
            if yr is not None:
                years.append(yr)
    year = min(years) if years else None

    genre_qids: list[str] = []
    for cl in claims.get("P136", []):
        gid = cl.get("mainsnak", {}).get("datavalue", {}).get("value", {}).get("id")
        if isinstance(gid, str) and gid not in genre_qids:
            genre_qids.append(gid)
    genre_qids = genre_qids[:8]

    genres: list[str] = []
    if genre_qids:
        try:
            g_resp = client.get(
                "https://www.wikidata.org/w/api.php",
                params={
                    "action": "wbgetentities",
                    "ids": "|".join(genre_qids),
                    "props": "labels",
                    "languages": "en",
                    "format": "json",
                },
                headers=_WIKI_HEADERS,
                timeout=12.0,
            )
            if g_resp.status_code == 200:
                g_entities = g_resp.json().get("entities", {})
                for gid in genre_qids:
                    g_lbl = (
                        g_entities.get(gid, {})
                        .get("labels", {})
                        .get("en", {})
                        .get("value")
                    )
                    if isinstance(g_lbl, str) and g_lbl.strip():
                        genres.append(g_lbl.strip().title())
        except (httpx.HTTPError, ValueError):
            pass

    try:
        wiki_resp = client.get(
            "https://en.wikipedia.org/w/api.php",
            params={
                "action": "query",
                "prop": "extracts",
                "explaintext": 1,
                "redirects": 1,
                "titles": article_title,
                "format": "json",
            },
            headers=_WIKI_HEADERS,
            timeout=12.0,
        )
    except httpx.HTTPError:
        return None
    if wiki_resp.status_code != 200:
        return None

    try:
        pages = wiki_resp.json().get("query", {}).get("pages", {})
    except ValueError:
        return None

    extract = ""
    page_title = film_label or article_title
    for page in pages.values():
        if isinstance(page, dict) and page.get("extract"):
            extract = str(page["extract"])
            page_title = str(page.get("title") or page_title)
            break

    if not extract:
        return None

    plot = _extract_wiki_plot(extract)
    if not plot:
        return None

    clean_title = re.sub(
        r"\s*\(\d{4}\s+film\)$|\s*\(film\)$|\s*\(TV series\)$", "", page_title
    ).strip()
    return {
        "title": film_label if film_label and not film_label.startswith("Q") else clean_title,
        "year": year,
        "genres": genres,
        "text": plot,
    }


def fetch_imdb_film(url_or_id: str, client: httpx.Client | None = None) -> ImdbFilmPreview:
    imdb_id = parse_imdb_id(url_or_id)
    owns_client = client is None
    http = client if client is not None else httpx.Client(follow_redirects=True)
    try:
        tier1 = _fetch_imdb_jsonld(imdb_id, http)
        if tier1 and len(tier1["text"].split()) >= 40:
            words = len(tier1["text"].split())
            return ImdbFilmPreview(
                imdb_id=imdb_id,
                title=tier1["title"],
                year=tier1["year"],
                genres=tier1["genres"],
                text=tier1["text"],
                word_count=words,
                source="imdb",
            )

        tier2 = _fetch_wikidata_wikipedia(imdb_id, http)
        if tier2 and tier2["text"]:
            title = (tier1 or {}).get("title") or tier2["title"]
            year = (tier1 or {}).get("year") or tier2["year"]
            genres = (tier1 or {}).get("genres") or tier2["genres"]
            source: Literal["imdb", "wikipedia", "imdb+wikipedia"] = (
                "imdb+wikipedia" if tier1 is not None else "wikipedia"
            )
            return ImdbFilmPreview(
                imdb_id=imdb_id,
                title=title,
                year=year,
                genres=genres,
                text=tier2["text"],
                word_count=len(tier2["text"].split()),
                source=source,
            )

        if tier1 and len(tier1["text"].split()) >= 10:
            return ImdbFilmPreview(
                imdb_id=imdb_id,
                title=tier1["title"],
                year=tier1["year"],
                genres=tier1["genres"],
                text=tier1["text"],
                word_count=len(tier1["text"].split()),
                source="imdb",
            )

        raise ImdbFetchError(
            f"Could not retrieve an English plot for IMDb ID '{imdb_id}' from IMDb or Wikidata/Wikipedia."
        )
    finally:
        if owns_client:
            http.close()
