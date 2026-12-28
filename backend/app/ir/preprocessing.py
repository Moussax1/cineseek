"""Ch. 2 automatic text preprocessing pipeline (lexical, stopwords, normalization)."""

from __future__ import annotations

from functools import lru_cache
import hashlib
import json
import os
from pathlib import Path
import re
from typing import Literal
import unicodedata

import nltk
from nltk.corpus import stopwords as nltk_stopwords
from nltk.corpus import wordnet
from nltk.stem import PorterStemmer, WordNetLemmatizer
from nltk.tag import PerceptronTagger
from pydantic import BaseModel, Field

PROJECT_ROOT = Path(__file__).resolve().parents[3]
LOCAL_NLTK_DIR = PROJECT_ROOT / "data" / "nltk_data"
POS_CACHE_PATH = PROJECT_ROOT / "data" / "pos_cache.json"
if LOCAL_NLTK_DIR.exists() and str(LOCAL_NLTK_DIR) not in nltk.data.path:
    nltk.data.path.insert(0, str(LOCAL_NLTK_DIR))

NormalizationMode = Literal["none", "porter", "lemmatize"]
_TOKEN_RE = re.compile(r"[a-z0-9]+")
_PORTER = PorterStemmer()
_LEMMATIZER = WordNetLemmatizer()


@lru_cache(maxsize=65536)
def _stem_cached(token: str) -> str:
    return _PORTER.stem(token)


@lru_cache(maxsize=65536)
def _lemmatize_cached(token: str, pos: str) -> str:
    return _LEMMATIZER.lemmatize(token, pos)


class IndexConfig(BaseModel):
    use_stopwords: bool = True
    max_df_ratio: float | None = Field(default=None, gt=0.0, le=1.0)
    normalization: NormalizationMode = "porter"


class PipelineTrace(BaseModel):
    raw_text: str
    lowercased: str
    raw_tokens: list[str]
    after_stopwords: list[str]
    normalized: list[str]
    removed_stopwords: list[str]


@lru_cache(maxsize=1)
def get_stopwords() -> frozenset[str]:
    return frozenset(nltk_stopwords.words("english"))


def normalize_lexical(text: str) -> str:
    decomposed = unicodedata.normalize("NFKD", text)
    stripped = "".join(ch for ch in decomposed if not unicodedata.combining(ch))
    return stripped.lower()


def tokenize(text: str) -> list[str]:
    return _TOKEN_RE.findall(normalize_lexical(text))


def _to_wordnet_pos(tag: str) -> str:
    if tag.startswith("J"):
        return wordnet.ADJ
    if tag.startswith("V"):
        return wordnet.VERB
    if tag.startswith("R"):
        return wordnet.ADV
    return wordnet.NOUN


_pos_cache: dict[str, list[list[str]]] | None = None
_pos_cache_dirty: bool = False


def _load_pos_cache() -> dict[str, list[list[str]]]:
    global _pos_cache
    if _pos_cache is None:
        if POS_CACHE_PATH.exists():
            try:
                _pos_cache = json.loads(POS_CACHE_PATH.read_text(encoding="utf-8"))
            except (json.JSONDecodeError, OSError):
                _pos_cache = {}
        else:
            _pos_cache = {}
    return _pos_cache


def flush_pos_cache() -> None:
    global _pos_cache_dirty
    if not _pos_cache_dirty or _pos_cache is None:
        return
    if os.environ.get("PYTEST_CURRENT_TEST"):
        return
    POS_CACHE_PATH.parent.mkdir(parents=True, exist_ok=True)
    POS_CACHE_PATH.write_text(
        json.dumps(_pos_cache, separators=(",", ":")),
        encoding="utf-8",
    )
    _pos_cache_dirty = False


@lru_cache(maxsize=1)
def _get_pos_tagger() -> PerceptronTagger:
    return PerceptronTagger()


@lru_cache(maxsize=4096)
def _pos_tag_text(lowercased_text: str) -> tuple[tuple[str, str], ...]:
    global _pos_cache_dirty
    cache = _load_pos_cache()
    key = hashlib.sha1(lowercased_text.encode("utf-8")).hexdigest()
    cached = cache.get(key)
    if cached is not None:
        return tuple((tok, pos) for tok, pos in cached)

    tokens = _TOKEN_RE.findall(lowercased_text)
    if not tokens:
        return ()
    pairs = [(tok, _to_wordnet_pos(tag)) for tok, tag in _get_pos_tagger().tag(tokens)]
    cache[key] = [[tok, pos] for tok, pos in pairs]
    _pos_cache_dirty = True
    return tuple(pairs)


def _lemmatize_tokens(
    tokens: list[str], lowercased_text: str | None = None
) -> list[str]:
    if not tokens:
        return []
    if lowercased_text is not None:
        return [_lemmatize_cached(tok, pos) for tok, pos in _pos_tag_text(lowercased_text)]
    return [
        _lemmatize_cached(tok, _to_wordnet_pos(tag))
        for tok, tag in _get_pos_tagger().tag(tokens)
    ]


def preprocess_text(text: str, config: IndexConfig) -> list[str]:
    lowercased = normalize_lexical(text)
    raw_tokens = _TOKEN_RE.findall(lowercased)
    if not raw_tokens:
        return []

    stop = get_stopwords() if config.use_stopwords else frozenset()

    # Ch. 2 Slides 37-38: POS tagging & lemmatization run before stopword elimination.
    if config.normalization == "lemmatize":
        lemmas = _lemmatize_tokens(raw_tokens, lowercased)
        return [tok for tok in lemmas if tok not in stop]

    filtered = [tok for tok in raw_tokens if tok not in stop]
    if config.normalization == "porter":
        return [_stem_cached(tok) for tok in filtered]
    return filtered


def preprocess_query_term(term: str, config: IndexConfig) -> str | None:
    lowercased = normalize_lexical(term)
    tokens = _TOKEN_RE.findall(lowercased)
    if not tokens:
        return None

    stop = get_stopwords() if config.use_stopwords else frozenset()
    if config.normalization == "lemmatize":
        lemmas = _lemmatize_tokens(tokens, lowercased)
        kept = [tok for tok in lemmas if tok not in stop]
        return kept[0] if kept else None

    kept = [tok for tok in tokens if tok not in stop]
    if not kept:
        return None
    if config.normalization == "porter":
        return _stem_cached(kept[0])
    return kept[0]


def trace_pipeline(text: str, config: IndexConfig) -> PipelineTrace:
    lowercased = normalize_lexical(text)
    raw_tokens = _TOKEN_RE.findall(lowercased)
    stop = get_stopwords() if config.use_stopwords else frozenset()

    if config.normalization == "lemmatize":
        lemmas = _lemmatize_tokens(raw_tokens, lowercased)
        removed = [tok for tok in lemmas if tok in stop]
        normalized = [tok for tok in lemmas if tok not in stop]
        after_stopwords = [tok for tok in raw_tokens if tok not in stop]
    else:
        removed = [tok for tok in raw_tokens if tok in stop]
        after_stopwords = [tok for tok in raw_tokens if tok not in stop]
        if config.normalization == "porter":
            normalized = [_stem_cached(tok) for tok in after_stopwords]
        else:
            normalized = list(after_stopwords)

    return PipelineTrace(
        raw_text=text,
        lowercased=lowercased,
        raw_tokens=raw_tokens,
        after_stopwords=after_stopwords,
        normalized=normalized,
        removed_stopwords=removed,
    )
