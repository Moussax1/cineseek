from backend.app.ir.preprocessing import (
    IndexConfig,
    preprocess_query_term,
    preprocess_text,
    trace_pipeline,
)


def test_lexical_accent_and_case_folding():
    cfg = IndexConfig(use_stopwords=False, normalization="none")
    assert preprocess_text("Café, ÉCOLE-101!", cfg) == ["cafe", "ecole", "101"]


def test_stopword_removal_and_none_mode():
    cfg_stop = IndexConfig(use_stopwords=True, normalization="none")
    cfg_keep = IndexConfig(use_stopwords=False, normalization="none")
    text = "The robot is on the planet and waiting"
    assert preprocess_text(text, cfg_stop) == ["robot", "planet", "waiting"]
    assert preprocess_text(text, cfg_keep) == ["the", "robot", "is", "on", "the", "planet", "and", "waiting"]


def test_porter_stemming():
    cfg = IndexConfig(use_stopwords=True, normalization="porter")
    assert preprocess_text("retrieving retrieval retrieved", cfg) == ["retriev", "retriev", "retriev"]


def test_lemmatization_runs_pos_before_stopword_filter():
    cfg = IndexConfig(use_stopwords=True, normalization="lemmatize")
    tokens = preprocess_text("The cats were running quickly", cfg)
    assert tokens == ["cat", "run", "quickly"]


def test_preprocess_query_term_stopword_returns_none():
    cfg_stop = IndexConfig(use_stopwords=True, normalization="porter")
    cfg_keep = IndexConfig(use_stopwords=False, normalization="porter")
    assert preprocess_query_term("the", cfg_stop) is None
    assert preprocess_query_term("the", cfg_keep) == "the"
    assert preprocess_query_term("running", cfg_stop) == "run"


def test_trace_pipeline_returns_all_stages():
    cfg = IndexConfig(use_stopwords=True, normalization="porter")
    trace = trace_pipeline("The Robots are Retrieving!", cfg)
    assert trace.lowercased == "the robots are retrieving!"
    assert trace.raw_tokens == ["the", "robots", "are", "retrieving"]
    assert trace.removed_stopwords == ["the", "are"]
    assert trace.after_stopwords == ["robots", "retrieving"]
    assert trace.normalized == ["robot", "retriev"]
