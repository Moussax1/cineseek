import json
import math
from pathlib import Path

import pytest

from backend.app.ir.indexer import DocumentRecord, build_index, build_matrix
from backend.app.ir.preprocessing import IndexConfig


def _load_td_revision_docs() -> list[DocumentRecord]:
    path = Path(__file__).resolve().parents[2] / "data" / "td_revision" / "docs.json"
    raw = json.loads(path.read_text(encoding="utf-8"))
    return [DocumentRecord(**row) for row in raw]


def test_revision_ex3_exact_weights_and_inverted_index():
    docs = _load_td_revision_docs()
    index = build_index(docs, IndexConfig(use_stopwords=True, normalization="none"))

    # Vocabulary keys are sorted alphabetically
    terms = list(index.terms.keys())
    assert terms == sorted(terms)

    # Exact values for the 5 Table 1 terms from revision.docx Ex. 3
    assert index.terms["databases"].df == 4
    assert index.terms["databases"].idf == pytest.approx(0.0)
    assert index.terms["image"].df == 4
    assert index.terms["image"].idf == pytest.approx(0.0)

    assert index.terms["huge"].df == 1
    assert index.terms["huge"].idf == pytest.approx(math.log10(4 / 1))
    assert index.terms["permanently"].df == 1
    assert index.terms["permanently"].idf == pytest.approx(math.log10(4 / 1))
    assert index.terms["store"].df == 3
    assert index.terms["store"].idf == pytest.approx(math.log10(4 / 3))

    # TF and TF-IDF checks
    assert index.doc_tfs["D4"]["image"] == 5
    assert index.doc_tfs["D4"]["databases"] == 3
    assert index.doc_tfs["D4"]["store"] == 3
    assert index.doc_weights["D4"]["image"] == pytest.approx(0.0)
    assert index.doc_weights["D4"]["store"] == pytest.approx(3 * math.log10(4 / 3))
    assert index.doc_weights["D1"]["huge"] == pytest.approx(1 * math.log10(4 / 1))

    # Inverted index postings sorted by doc_id with exact tf
    store_postings = [(p.doc_id, p.tf) for p in index.terms["store"].postings]
    assert store_postings == [("D2", 1), ("D3", 1), ("D4", 3)]


def test_max_df_ratio_threshold():
    docs = _load_td_revision_docs()
    index = build_index(docs, IndexConfig(use_stopwords=True, max_df_ratio=0.75, normalization="none"))
    assert "image" not in index.terms
    assert "databases" not in index.terms
    assert "store" in index.terms
    assert {"image", "databases"}.issubset(index.dropped_high_df_terms)


def test_all_stopword_document_fuzzy_weights_zero_safe():
    docs = [
        DocumentRecord(doc_id="D1", title="Stopwords", text="the and is of"),
        DocumentRecord(doc_id="D2", title="Signal", text="cinema projector"),
    ]
    index = build_index(docs, IndexConfig(use_stopwords=True, normalization="none"))
    assert index.doc_norms["D1"] == 0.0
    assert index.doc_fuzzy_weights["D1"] == {}
    assert index.doc_fuzzy_weights["D2"]["cinema"] == pytest.approx(1.0)


def test_build_matrix_small_vs_large_corpus():
    docs = _load_td_revision_docs()
    index = build_index(docs, IndexConfig(use_stopwords=True, normalization="none"))
    matrix = build_matrix(index)
    assert matrix["doc_ids"] == ["D1", "D2", "D3", "D4"]
    assert "store" in matrix["terms"]
    store_idx = matrix["terms"].index("store")
    assert [row[store_idx] for row in matrix["presence"]] == [0, 1, 1, 1]
    assert [row[store_idx] for row in matrix["tf"]] == [0, 1, 1, 3]

    many_docs = [DocumentRecord(doc_id=f"X{i}", title=f"Doc {i}", text="cinema") for i in range(26)]
    big_index = build_index(many_docs, IndexConfig())
    with pytest.raises(ValueError, match="25"):
        build_matrix(big_index)
