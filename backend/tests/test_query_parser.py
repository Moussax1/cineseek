import pytest

from backend.app.ir.preprocessing import IndexConfig
from backend.app.ir.query_parser import (
    AndNode,
    NotNode,
    OrNode,
    QueryParseError,
    TermNode,
    parse_query,
)


def test_precedence_not_and_or():
    cfg = IndexConfig(use_stopwords=True, normalization="none")
    parsed = parse_query("alpha OR beta AND NOT gamma", cfg)
    assert isinstance(parsed.ast, OrNode)
    assert isinstance(parsed.ast.left, TermNode) and parsed.ast.left.term == "alpha"
    assert isinstance(parsed.ast.right, AndNode)
    assert isinstance(parsed.ast.right.left, TermNode) and parsed.ast.right.left.term == "beta"
    assert isinstance(parsed.ast.right.right, NotNode)
    assert isinstance(parsed.ast.right.right.child, TermNode) and parsed.ast.right.right.child.term == "gamma"


def test_parentheses_override_precedence():
    cfg = IndexConfig(use_stopwords=True, normalization="none")
    parsed = parse_query("(alpha OR beta) AND gamma", cfg)
    assert isinstance(parsed.ast, AndNode)
    assert isinstance(parsed.ast.left, OrNode)
    assert isinstance(parsed.ast.right, TermNode) and parsed.ast.right.term == "gamma"


def test_implicit_and_and_or():
    cfg = IndexConfig(use_stopwords=True, normalization="none")
    p_and = parse_query("time travel paradox", cfg, implicit_op="AND")
    assert isinstance(p_and.ast, AndNode)
    assert p_and.terms == ["time", "travel", "paradox"]

    p_or = parse_query("robot (planet OR mars)", cfg, implicit_op="OR")
    assert isinstance(p_or.ast, OrNode)
    assert isinstance(p_or.ast.left, TermNode) and p_or.ast.left.term == "robot"
    assert isinstance(p_or.ast.right, OrNode)


def test_stopword_pruning_simplifies_ast_with_warnings():
    cfg = IndexConfig(use_stopwords=True, normalization="none")
    parsed = parse_query("the AND time AND the OR a", cfg)
    assert isinstance(parsed.ast, TermNode)
    assert parsed.ast.term == "time"
    assert parsed.warnings == ["Pruned 2 stopwords/high-DF terms from AST: the, a"]

    only_not_stop = parse_query("NOT the", cfg)
    assert only_not_stop.ast is None
    assert only_not_stop.warnings == [
        "Pruned 1 stopword/high-DF term from AST: the",
        "Dropped NOT operator whose operand was pruned as a stopword.",
    ]

    all_stop = parse_query("the AND of", cfg)
    assert all_stop.ast is None
    assert all_stop.warnings == ["Pruned 2 stopwords/high-DF terms from AST: the, of"]


def test_ast_repr_flattens_chains_and_preserves_precedence():
    cfg = IndexConfig(use_stopwords=True, normalization="none")
    assert parse_query("alpha beta gamma delta", cfg, implicit_op="AND").ast_repr == (
        "alpha AND beta AND gamma AND delta"
    )
    assert parse_query("alpha beta gamma", cfg, implicit_op="OR").ast_repr == (
        "alpha OR beta OR gamma"
    )
    assert parse_query("(alpha OR beta) AND gamma", cfg).ast_repr == "(alpha OR beta) AND gamma"
    assert parse_query("alpha OR beta AND NOT gamma", cfg).ast_repr == (
        "alpha OR beta AND NOT gamma"
    )


def test_non_stopword_oov_kept_in_ast():
    cfg = IndexConfig(use_stopwords=True, normalization="none")
    parsed = parse_query("xylophonez AND robot", cfg)
    assert isinstance(parsed.ast, AndNode)
    assert parsed.terms == ["xylophonez", "robot"]
    assert parsed.warnings == []


@pytest.mark.parametrize(
    "bad_query",
    ["", "   ", "AND robot", "robot AND", "(robot OR mars", "robot )", "robot OR AND mars", "()"],
)
def test_malformed_queries_raise_query_parse_error(bad_query: str):
    cfg = IndexConfig(use_stopwords=True, normalization="none")
    with pytest.raises(QueryParseError):
        parse_query(bad_query, cfg)
