import json
import math
from pathlib import Path

import pytest

from backend.app.ir.indexer import DocumentRecord, build_index
from backend.app.ir.models import (
    MetadataFilters,
    explain_document,
    run_search,
)
from backend.app.ir.preprocessing import IndexConfig


def _load_td_revision_index():
    path = Path(__file__).resolve().parents[2] / "data" / "td_revision" / "docs.json"
    docs = [DocumentRecord(**row) for row in json.loads(path.read_text(encoding="utf-8"))]
    return build_index(docs, IndexConfig(use_stopwords=True, normalization="none"))


def test_vsm_matches_course_cosine_and_angle():
    index = _load_td_revision_index()
    _, warnings, results = run_search(index, "store huge", model="vsm")
    assert warnings == []
    vsm = results["vsm"]
    assert vsm.ranked is True
    assert vsm.total_hits == 4
    # D1 has 'huge' (high idf), D4 has 3x 'store', D2/D3 have 1x 'store'
    assert vsm.hits[0].doc_id == "D1"
    for hit in vsm.hits:
        assert 0.0 < hit.score <= 1.0
        expected_angle = math.degrees(math.acos(max(-1.0, min(1.0, hit.score))))
        assert hit.angle_deg == pytest.approx(expected_angle, abs=0.05)


def test_vsm_zero_idf_query_returns_empty_with_warning():
    index = _load_td_revision_index()
    _, warnings, results = run_search(index, "databases image", model="vsm")
    vsm = results["vsm"]
    assert vsm.total_hits == 0
    assert vsm.hits == []
    assert any("norm" in w.lower() or "idf" in w.lower() for w in warnings)


def test_strict_boolean_unranked_and_full_corpus_not():
    index = _load_td_revision_index()
    _, _, results = run_search(index, "NOT huge", model="boolean")
    b = results["boolean"]
    assert b.ranked is False
    assert b.total_hits == 3
    assert [h.doc_id for h in b.hits] == ["D2", "D3", "D4"]


def test_fuzzy_boolean_scores_bounded_0_1_and_ranked():
    index = _load_td_revision_index()
    _, _, results = run_search(index, "huge OR store", model="fuzzy")
    f = results["fuzzy"]
    assert f.ranked is True
    scores = [h.score for h in f.hits]
    assert all(0.0 < s <= 1.0 for s in scores)
    assert scores == sorted(scores, reverse=True)
    # In D1, huge is max weight -> fuzzy weight 1.0
    assert f.hits[0].doc_id == "D1"
    assert f.hits[0].score == pytest.approx(1.0)


def test_not_respects_metadata_filters():
    docs = [
        DocumentRecord(doc_id="M1", title="Old Drama", year=2005, genres=["Drama"], text="detective mystery"),
        DocumentRecord(doc_id="M2", title="New Thriller", year=2018, genres=["Thriller"], text="detective mystery"),
        DocumentRecord(doc_id="M3", title="New Comedy", year=2020, genres=["Comedy"], text="funny comedy joke"),
    ]
    index = build_index(docs, IndexConfig(use_stopwords=True, normalization="none"))
    filters = MetadataFilters(year_min=2010)

    _, _, bool_res = run_search(index, "NOT comedy", model="boolean", filters=filters)
    assert [h.doc_id for h in bool_res["boolean"].hits] == ["M2"]
    assert bool_res["boolean"].total_hits == 1

    _, _, fuzzy_res = run_search(index, "NOT comedy", model="fuzzy", filters=filters)
    assert [h.doc_id for h in fuzzy_res["fuzzy"].hits] == ["M2"]
    assert fuzzy_res["fuzzy"].total_hits == 1


def test_explain_document_vsm_and_fuzzy_ast():
    index = _load_td_revision_index()
    _, _, search_res = run_search(index, "store huge", model="all")

    vsm_top = search_res["vsm"].hits[0]
    vsm_exp = explain_document(index, "store huge", vsm_top.doc_id, model="vsm")
    assert vsm_exp.score == pytest.approx(vsm_top.score, abs=1e-4)
    assert sum(t.contribution_pct for t in vsm_exp.vsm_terms) == pytest.approx(100.0, abs=0.2)

    _, _, fuzzy_res = run_search(index, "store OR huge", model="fuzzy")
    fuzzy_top = fuzzy_res["fuzzy"].hits[0]
    fuzzy_exp = explain_document(index, "store OR huge", fuzzy_top.doc_id, model="fuzzy")
    assert fuzzy_exp.ast_tree is not None
    assert fuzzy_exp.ast_tree.node_type == "OR"
    assert fuzzy_exp.ast_tree.value == pytest.approx(fuzzy_top.score, abs=1e-4)
