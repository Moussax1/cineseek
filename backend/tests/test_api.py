from fastapi.testclient import TestClient

from backend.app.main import app


def test_startup_loads_cineseek_and_facets():
    with TestClient(app) as client:
        res = client.get("/api/corpora")
        assert res.status_code == 200
        body = res.json()
        assert body["active_id"] == "cineseek"
        cine = next(c for c in body["corpora"] if c["id"] == "cineseek")
        assert cine["doc_count"] >= 1500
        assert body["facets"]["year_min"] is not None
        assert body["facets"]["year_max"] is not None
        assert len(body["facets"]["genres"]) > 5

        dq = client.get("/api/corpora/demo-queries")
        assert dq.status_code == 200
        assert len(dq.json()) >= 6


def test_search_with_metadata_filters_and_explain():
    with TestClient(app) as client:
        res = client.post(
            "/api/search",
            json={
                "query": "time travel",
                "model": "all",
                "implicit_op": "AND",
                "filters": {"year_min": 2000, "genres": ["Science Fiction"]},
                "top_k": 10,
            },
        )
        assert res.status_code == 200
        data = res.json()
        vsm_hits = data["results_by_model"]["vsm"]["hits"]
        assert len(vsm_hits) > 0
        for h in vsm_hits:
            assert h["year"] >= 2000
            assert "Science Fiction" in h["genres"]

        doc_id = vsm_hits[0]["doc_id"]
        exp_vsm = client.post(
            "/api/search/explain",
            json={"query": "time travel", "doc_id": doc_id, "model": "vsm", "implicit_op": "AND"},
        )
        assert exp_vsm.status_code == 200
        assert len(exp_vsm.json()["vsm_terms"]) >= 1

        exp_fuzzy = client.post(
            "/api/search/explain",
            json={"query": "time travel", "doc_id": doc_id, "model": "fuzzy", "implicit_op": "AND"},
        )
        assert exp_fuzzy.status_code == 200
        assert exp_fuzzy.json()["ast_tree"]["node_type"] == "AND"

        bad = client.post("/api/search", json={"query": "AND travel", "model": "boolean"})
        assert bad.status_code == 400


def test_matrix_endpoint_small_vs_large():
    with TestClient(app) as client:
        big = client.get("/api/index/matrix")
        assert big.status_code == 400

        sel = client.post("/api/corpora/select", json={"corpus_id": "td_revision"})
        assert sel.status_code == 200
        small = client.get("/api/index/matrix")
        assert small.status_code == 200
        mat = small.json()
        assert mat["doc_ids"] == ["D1", "D2", "D3", "D4"]
        assert len(mat["presence"]) == 4

        # Restore default cineseek
        client.post("/api/corpora/select", json={"corpus_id": "cineseek"})


def test_upload_valid_and_invalid_txt():
    with TestClient(app) as client:
        bad_bytes = client.post(
            "/api/corpora/upload",
            files={"files": ("bad.txt", b"\xff\xfe\x00\x80", "text/plain")},
        )
        assert bad_bytes.status_code == 400

        empty_txt = client.post(
            "/api/corpora/upload",
            files={"files": ("empty.txt", b"   ", "text/plain")},
        )
        assert empty_txt.status_code == 400

        ok = client.post(
            "/api/corpora/upload",
            files=[
                ("files", ("film_a.txt", b"A brave robot explores a distant red planet", "text/plain")),
                ("files", ("film_b.txt", b"A bank heist team plans a daring escape", "text/plain")),
            ],
        )
        assert ok.status_code == 200
        assert ok.json()["doc_count"] == 2
        assert ok.json()["active_id"] == "custom"

        client.post("/api/corpora/select", json={"corpus_id": "cineseek"})


def test_live_custom_evaluate_cranfield_batch_and_png_export():
    with TestClient(app) as client:
        live = client.post(
            "/api/evaluate/single",
            json={
                "query_text": "robot planet",
                "model": "vsm",
                "implicit_op": "AND",
                "top_k": 5,
                "relevant_doc_ids": [],
            },
        )
        assert live.status_code == 200
        assert live.json()["retrieved_count"] > 0

        # Evaluate with first returned doc marked relevant
        first_id = live.json()["ranks"][0]["doc_id"]
        live_marked = client.post(
            "/api/evaluate/single",
            json={
                "query_text": "robot planet",
                "model": "vsm",
                "implicit_op": "AND",
                "top_k": 5,
                "relevant_doc_ids": [first_id],
            },
        )
        assert live_marked.status_code == 200
        assert live_marked.json()["ranks"][0]["precision"] == 1.0

        png = client.post(
            "/api/evaluate/export/png",
            json={
                "title": "CineSeek Live PR",
                "series": [
                    {
                        "label": "VSM",
                        "query_count": 1,
                        "interpolated_11pt": live_marked.json()["interpolated_11pt"],
                        "mean_ap_11pt": live_marked.json()["avg_precision_11pt"],
                    }
                ],
                "raw_curve": live_marked.json()["raw_curve"],
            },
        )
        assert png.status_code == 200
        assert png.headers["content-type"] == "image/png"
        assert png.content.startswith(b"\x89PNG\r\n\x1a\n")

        client.post("/api/corpora/select", json={"corpus_id": "cranfield"})
        batch = client.post(
            "/api/evaluate/batch",
            json={"mode": "models", "query_limit": 5, "implicit_op": "OR"},
        )
        assert batch.status_code == 200
        assert len(batch.json()["series"]) == 3
        client.post("/api/corpora/select", json={"corpus_id": "cineseek"})
