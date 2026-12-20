import json
from pathlib import Path

from fastapi.testclient import TestClient
import httpx
import pytest

from backend.app.ir import corpus_store
from backend.app.ir.imdb_importer import (
    ImdbFetchError,
    fetch_imdb_film,
    parse_imdb_id,
)
from backend.app.main import app


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("https://www.imdb.com/title/tt1375666/", "tt1375666"),
        ("https://www.imdb.com/title/tt1375666/plotsummary", "tt1375666"),
        ("https://m.imdb.com/title/tt0816692/?ref_=nv_sr_srsg_0", "tt0816692"),
        ("tt0816692", "tt0816692"),
        ("  TT1375666  ", "tt1375666"),
    ],
)
def test_parse_imdb_id_valid(raw: str, expected: str):
    assert parse_imdb_id(raw) == expected


@pytest.mark.parametrize(
    "bad",
    ["", "   ", "https://example.com/title/123", "tt123", "imdb.com/name/nm0000138/"],
)
def test_parse_imdb_id_invalid(bad: str):
    with pytest.raises(ValueError):
        parse_imdb_id(bad)


def test_tier1_imdb_jsonld_success():
    long_plot = " ".join(["dream"] * 45)
    ld_json = json.dumps(
        {
            "@type": "Movie",
            "name": "Inception",
            "datePublished": "2010-07-16",
            "genre": ["Action", "Sci-Fi"],
            "description": long_plot,
        }
    )
    html = f'<html><head><script type="application/ld+json">{ld_json}</script></head></html>'

    def handler(request: httpx.Request) -> httpx.Response:
        if "imdb.com" in str(request.url):
            return httpx.Response(200, text=html)
        raise AssertionError(f"Unexpected Tier 2 call: {request.url}")

    transport = httpx.MockTransport(handler)
    with httpx.Client(transport=transport) as client:
        preview = fetch_imdb_film("https://www.imdb.com/title/tt1375666/", client=client)

    assert preview.imdb_id == "tt1375666"
    assert preview.title == "Inception"
    assert preview.year == 2010
    assert preview.genres == ["Action", "Sci-Fi"]
    assert preview.word_count == 45
    assert preview.source == "imdb"


def test_tier1_403_falls_back_to_wikidata_and_wikipedia():
    wiki_extract = (
        "Interstellar is a 2014 epic science fiction film directed by Christopher Nolan.\n\n"
        "== Plot ==\n"
        "In 2067, crop blights and dust storms threaten humanity's survival on Earth. "
        "Cooper, a former NASA pilot, joins an expedition through a wormhole near Saturn "
        "to find a habitable planet for humanity across distant galaxies.\n\n"
        "== Cast ==\n"
        "Matthew McConaughey as Cooper."
    )

    def handler(request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        if "imdb.com" in url:
            return httpx.Response(403, text="Forbidden")
        if "www.wikidata.org/w/api.php" in url:
            params = request.url.params
            if params.get("action") == "query":
                return httpx.Response(
                    200,
                    json={"query": {"search": [{"title": "Q13417189"}]}},
                )
            if params.get("action") == "wbgetentities":
                ids = params.get("ids", "")
                if ids == "Q13417189":
                    return httpx.Response(
                        200,
                        json={
                            "entities": {
                                "Q13417189": {
                                    "labels": {"en": {"value": "Interstellar"}},
                                    "sitelinks": {"enwiki": {"title": "Interstellar (film)"}},
                                    "claims": {
                                        "P577": [{"mainsnak": {"datavalue": {"value": {"time": "+2014-11-05T00:00:00Z"}}}}],
                                        "P136": [{"mainsnak": {"datavalue": {"value": {"id": "Q471839"}}}}],
                                    },
                                }
                            }
                        },
                    )
                return httpx.Response(
                    200,
                    json={
                        "entities": {
                            "Q471839": {"labels": {"en": {"value": "science fiction film"}}}
                        }
                    },
                )
        if "en.wikipedia.org" in url:
            return httpx.Response(
                200,
                json={
                    "query": {
                        "pages": {
                            "123": {
                                "title": "Interstellar (film)",
                                "extract": wiki_extract,
                            }
                        }
                    }
                },
            )
        raise AssertionError(f"Unexpected URL: {url}")

    transport = httpx.MockTransport(handler)
    with httpx.Client(transport=transport) as client:
        preview = fetch_imdb_film("tt0816692", client=client)

    assert preview.imdb_id == "tt0816692"
    assert preview.title == "Interstellar"
    assert preview.year == 2014
    assert preview.genres == ["Science Fiction Film"]
    assert "wormhole near Saturn" in preview.text
    assert "Matthew McConaughey" not in preview.text
    assert preview.source == "wikipedia"


def test_both_tiers_failing_raises_fetch_error():
    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(403, text="Blocked")

    transport = httpx.MockTransport(handler)
    with httpx.Client(transport=transport) as client:
        with pytest.raises(ImdbFetchError):
            fetch_imdb_film("tt9999999", client=client)


def test_imdb_add_persists_dedupes_and_reindexes(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    user_file = tmp_path / "user_added.json"
    monkeypatch.setattr(corpus_store, "USER_ADDED_PATH", user_file)

    # Mock preview endpoint upstream call too
    with TestClient(app) as client:
        bad_preview = client.post("/api/corpora/imdb/preview", json={"url": "not-an-imdb-url"})
        assert bad_preview.status_code == 400

        payload = {
            "imdb_id": "tt9912345",
            "title": "Chrono Nebula Signal",
            "year": 2029,
            "genres": ["Science Fiction", "Mystery"],
            "text": "An archivist decodes a tachyonic radio broadcast from an orbiting space station around Neptune.",
        }
        added = client.post("/api/corpora/imdb/add", json=payload)
        assert added.status_code == 200
        body = added.json()
        assert body["doc_id"] == "tt9912345"
        assert body["active_id"] == "cineseek"
        assert user_file.exists()

        # Verify immediately searchable via /api/search
        search = client.post(
            "/api/search",
            json={"query": "tachyonic Neptune", "model": "vsm", "implicit_op": "AND", "top_k": 5},
        )
        assert search.status_code == 200
        hits = search.json()["results_by_model"]["vsm"]["hits"]
        assert any(h["doc_id"] == "tt9912345" for h in hits)

        # Duplicate ID returns 409
        dup_id = client.post("/api/corpora/imdb/add", json=payload)
        assert dup_id.status_code == 409

        # Duplicate (title, year) with different imdb_id returns 409
        dup_title = client.post(
            "/api/corpora/imdb/add",
            json={**payload, "imdb_id": "tt9912346", "title": "  chrono nebula signal "},
        )
        assert dup_title.status_code == 409

        # Reload store cleanly to reset state for remaining suite
        corpus_store.store._loaded = False
        corpus_store.store.corpora.clear()
        corpus_store.store.load_initial()
