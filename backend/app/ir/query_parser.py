"""Ch. 3 Boolean/Fuzzy lexer, recursive-descent AST parser, and stopword pruner."""

from __future__ import annotations

from dataclasses import dataclass
import re
from typing import Literal, Union

from backend.app.ir.preprocessing import IndexConfig, normalize_lexical, preprocess_query_term

_LEX_RE = re.compile(r"\(|\)|[a-z0-9]+")


class QueryParseError(ValueError):
    """Raised when a Boolean/Fuzzy query string has invalid syntax."""


@dataclass(frozen=True, slots=True)
class TermNode:
    raw_term: str
    term: str


@dataclass(frozen=True, slots=True)
class NotNode:
    child: "ASTNode"


@dataclass(frozen=True, slots=True)
class AndNode:
    left: "ASTNode"
    right: "ASTNode"


@dataclass(frozen=True, slots=True)
class OrNode:
    left: "ASTNode"
    right: "ASTNode"


ASTNode = Union[TermNode, NotNode, AndNode, OrNode]


@dataclass
class ParsedQuery:
    ast: ASTNode | None
    ast_repr: str
    terms: list[str]
    warnings: list[str]


def _lex(query: str, implicit_op: Literal["AND", "OR"]) -> list[tuple[str, str]]:
    raw_parts = _LEX_RE.findall(normalize_lexical(query))
    if not raw_parts:
        raise QueryParseError("Query cannot be empty.")

    classified: list[tuple[str, str]] = []
    for part in raw_parts:
        if part == "(":
            classified.append(("LPAREN", part))
        elif part == ")":
            classified.append(("RPAREN", part))
        elif part == "and":
            classified.append(("AND", "AND"))
        elif part == "or":
            classified.append(("OR", "OR"))
        elif part == "not":
            classified.append(("NOT", "NOT"))
        else:
            classified.append(("TERM", part))

    tokens: list[tuple[str, str]] = []
    for tok in classified:
        if tokens:
            prev_kind = tokens[-1][0]
            curr_kind = tok[0]
            if prev_kind in ("TERM", "RPAREN") and curr_kind in ("TERM", "LPAREN", "NOT"):
                tokens.append((implicit_op, implicit_op))
        tokens.append(tok)
    return tokens


class _Parser:
    def __init__(self, tokens: list[tuple[str, str]]) -> None:
        self.tokens = tokens
        self.pos = 0

    def _peek(self) -> tuple[str, str] | None:
        return self.tokens[self.pos] if self.pos < len(self.tokens) else None

    def _consume(self) -> tuple[str, str]:
        tok = self.tokens[self.pos]
        self.pos += 1
        return tok

    def parse(self) -> ASTNode:
        node = self._parse_or()
        if self._peek() is not None:
            raise QueryParseError(f"Unexpected token '{self._peek()[1]}' in query.")
        return node

    def _parse_or(self) -> ASTNode:
        node = self._parse_and()
        while (tok := self._peek()) is not None and tok[0] == "OR":
            self._consume()
            right = self._parse_and()
            node = OrNode(left=node, right=right)
        return node

    def _parse_and(self) -> ASTNode:
        node = self._parse_not()
        while (tok := self._peek()) is not None and tok[0] == "AND":
            self._consume()
            right = self._parse_not()
            node = AndNode(left=node, right=right)
        return node

    def _parse_not(self) -> ASTNode:
        if (tok := self._peek()) is not None and tok[0] == "NOT":
            self._consume()
            return NotNode(child=self._parse_not())
        return self._parse_primary()

    def _parse_primary(self) -> ASTNode:
        tok = self._peek()
        if tok is None:
            raise QueryParseError("Unexpected end of query.")
        kind, val = tok
        if kind == "LPAREN":
            self._consume()
            if (nxt := self._peek()) is not None and nxt[0] == "RPAREN":
                raise QueryParseError("Empty parentheses '()' are not allowed.")
            inner = self._parse_or()
            closing = self._peek()
            if closing is None or closing[0] != "RPAREN":
                raise QueryParseError("Missing closing parenthesis ')'.")
            self._consume()
            return inner
        if kind == "TERM":
            self._consume()
            return TermNode(raw_term=val, term=val)
        raise QueryParseError(f"Unexpected token '{val}' where a term or '(' was expected.")


@dataclass
class _PruneStats:
    dropped_terms: list[str]
    dropped_not: bool = False


def _prune_and_normalize(
    node: ASTNode,
    config: IndexConfig,
    extra_stopwords: frozenset[str],
    stats: _PruneStats,
) -> ASTNode | None:
    if isinstance(node, TermNode):
        norm = preprocess_query_term(node.raw_term, config)
        if norm is None or norm in extra_stopwords:
            if node.raw_term not in stats.dropped_terms:
                stats.dropped_terms.append(node.raw_term)
            return None
        return TermNode(raw_term=node.raw_term, term=norm)

    if isinstance(node, NotNode):
        child = _prune_and_normalize(node.child, config, extra_stopwords, stats)
        if child is None:
            stats.dropped_not = True
            return None
        return NotNode(child=child)

    if isinstance(node, AndNode):
        left = _prune_and_normalize(node.left, config, extra_stopwords, stats)
        right = _prune_and_normalize(node.right, config, extra_stopwords, stats)
        if left is None:
            return right
        if right is None:
            return left
        return AndNode(left=left, right=right)

    # OrNode
    left = _prune_and_normalize(node.left, config, extra_stopwords, stats)
    right = _prune_and_normalize(node.right, config, extra_stopwords, stats)
    if left is None:
        return right
    if right is None:
        return left
    return OrNode(left=left, right=right)


def _collect_terms(node: ASTNode | None, out: list[str]) -> None:
    if node is None:
        return
    if isinstance(node, TermNode):
        if node.term not in out:
            out.append(node.term)
    elif isinstance(node, NotNode):
        _collect_terms(node.child, out)
    else:
        _collect_terms(node.left, out)
        _collect_terms(node.right, out)


def _flatten_binop(node: ASTNode, op_cls: type[AndNode] | type[OrNode]) -> list[ASTNode]:
    if isinstance(node, op_cls):
        return [*_flatten_binop(node.left, op_cls), *_flatten_binop(node.right, op_cls)]
    return [node]


def ast_to_string(node: ASTNode | None) -> str:
    if node is None:
        return "<EMPTY>"
    if isinstance(node, TermNode):
        return node.term
    if isinstance(node, NotNode):
        inner = ast_to_string(node.child)
        return f"NOT ({inner})" if isinstance(node.child, (AndNode, OrNode)) else f"NOT {inner}"
    if isinstance(node, AndNode):
        parts: list[str] = []
        for child in _flatten_binop(node, AndNode):
            rendered = ast_to_string(child)
            parts.append(f"({rendered})" if isinstance(child, OrNode) else rendered)
        return " AND ".join(parts)
    return " OR ".join(ast_to_string(child) for child in _flatten_binop(node, OrNode))


def parse_query(
    query: str,
    config: IndexConfig,
    implicit_op: Literal["AND", "OR"] = "AND",
    extra_stopwords: frozenset[str] = frozenset(),
) -> ParsedQuery:
    tokens = _lex(query, implicit_op)
    raw_ast = _Parser(tokens).parse()
    stats = _PruneStats(dropped_terms=[])
    pruned = _prune_and_normalize(raw_ast, config, extra_stopwords, stats)
    warnings: list[str] = []
    if stats.dropped_terms:
        count = len(stats.dropped_terms)
        label = "stopword/high-DF term" if count == 1 else "stopwords/high-DF terms"
        warnings.append(f"Pruned {count} {label} from AST: {', '.join(stats.dropped_terms)}")
    if stats.dropped_not:
        warnings.append("Dropped NOT operator whose operand was pruned as a stopword.")
    terms: list[str] = []
    _collect_terms(pruned, terms)
    return ParsedQuery(
        ast=pruned,
        ast_repr=ast_to_string(pruned),
        terms=terms,
        warnings=warnings,
    )
