"""Ch. 2 automatic text preprocessing pipeline (lexical, stopwords, normalization)."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
import re
from typing import Literal
import unicodedata

import nltk
from nltk.corpus import stopwords as nltk_stopwords
from nltk.corpus import wordnet
from nltk.stem import PorterStemmer, WordNetLemmatizer
from pydantic import BaseModel, Field

PROJECT_ROOT = Path(__file__).resolve().parents[3]
LOCAL_NLTK_DIR = PROJECT_ROOT / "data" / "nltk_data"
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


def _lemmatize_tokens(tokens: list[str]) -> list[str]:
    if not tokens:
        return []
    tagged = nltk.pos_tag(tokens)
    return [_lemmatize_cached(tok, _to_wordnet_pos(tag)) for tok, tag in tagged]


def preprocess_text(text: str, config: IndexConfig) -> list[str]:
    raw_tokens = tokenize(text)
    if not raw_tokens:
        return []

    stop = get_stopwords() if config.use_stopwords else frozenset()

    # Ch. 2 Slides 37-38: POS tagging & lemmatization run before stopword elimination.
    if config.normalization == "lemmatize":
        lemmas = _lemmatize_tokens(raw_tokens)
        return [tok for tok in lemmas if tok not in stop]

    filtered = [tok for tok in raw_tokens if tok not in stop]
    if config.normalization == "porter":
        return [_stem_cached(tok) for tok in filtered]
    return filtered


def preprocess_query_term(term: str, config: IndexConfig) -> str | None:
    tokens = tokenize(term)
    if not tokens:
        return None

    stop = get_stopwords() if config.use_stopwords else frozenset()
    if config.normalization == "lemmatize":
        lemmas = _lemmatize_tokens(tokens)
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
        lemmas = _lemmatize_tokens(raw_tokens)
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
