"""Find what documents have in common, from the words they use.

No model is involved: a word or a pair of words is a topic of a document when it
is frequent there and rare elsewhere (TF-IDF), and two documents are linked when
their topics overlap (cosine similarity).
"""

from __future__ import annotations

import math
import re
from collections import Counter
from dataclasses import dataclass

_WORD = re.compile(r"[^\W\d_][\w'’-]*", re.UNICODE)
_STOPWORDS = frozenset("""
    one two three four five six seven eight nine ten first second third last next day
    another days week weeks month months year years
    a about above after again all also am an and any are as at be because been before
    being below between both but by can could did do does doing done down during each
    either etc every few for from further get had has have having he her here hers him
    his how however i if in into is it its itself just let may me might more most must
    my neither no nor not now of off on once one only or other our out over own per
    please same shall she should since so some such than that the their them then there
    these they this those through to too two under until up upon us use used using very
    via was we were what when where which while who whom why will with within without
    would yes yet you your
    """.split())

TOPICS_PER_DOCUMENT = 6
TOPICS_PER_LINK = 4
LINKS_PER_DOCUMENT = 3
MIN_STRENGTH = 0.04


@dataclass(frozen=True, slots=True)
class MapDocument:
    id: str
    title: str
    source_type: str
    chunk_count: int
    text: str


def build_topic_map(documents: list[MapDocument]) -> dict:
    counts = [_terms(document.text) for document in documents]
    seen_in = Counter(term for terms in counts for term in terms)
    vectors = [_weigh(terms, seen_in, len(documents)) for terms in counts]

    return {
        "documents": [
            {
                "id": document.id,
                "title": document.title,
                "source_type": document.source_type,
                "chunk_count": document.chunk_count,
                "topics": _strongest(vector, TOPICS_PER_DOCUMENT),
            }
            for document, vector in zip(documents, vectors)
        ],
        "links": _links(documents, vectors),
    }


def _terms(text: str) -> Counter[str]:
    """Count meaningful words, and pairs of them that occur more than once."""
    words = [w.lower().replace("’", "'").strip("'-") for w in _WORD.findall(text)]
    words = [w.removesuffix("'s") for w in words]
    useful = [len(w) > 2 and w not in _STOPWORDS for w in words]
    singles = Counter(w for w, ok in zip(words, useful) if ok)
    pairs = Counter(
        f"{first} {second}"
        for first, second, ok_first, ok_second in zip(
            words, words[1:], useful, useful[1:]
        )
        if ok_first and ok_second
    )
    return singles + Counter({pair: n for pair, n in pairs.items() if n > 1})


def _weigh(terms: Counter[str], seen_in: Counter[str], total: int) -> dict[str, float]:
    weights = {
        term: (1 + math.log(count)) * math.log(1 + total / seen_in[term])
        for term, count in terms.items()
    }
    length = math.sqrt(sum(weight**2 for weight in weights.values())) or 1.0
    return {term: weight / length for term, weight in weights.items()}


def _links(documents: list[MapDocument], vectors: list[dict[str, float]]) -> list[dict]:
    """Keep each document's strongest links, so the map stays readable."""
    pairs = []
    for i, first in enumerate(vectors):
        for j in range(i + 1, len(vectors)):
            second = vectors[j]
            shared = {t: first[t] * second[t] for t in first.keys() & second.keys()}
            strength = sum(shared.values())
            if strength >= MIN_STRENGTH:
                pairs.append((strength, i, j, shared))

    links, used = [], Counter()
    for strength, i, j, shared in sorted(pairs, key=lambda p: (-p[0], p[1], p[2])):
        if min(used[i], used[j]) >= LINKS_PER_DOCUMENT:
            continue
        used.update((i, j))
        links.append(
            {
                "source": documents[i].id,
                "target": documents[j].id,
                "strength": round(strength, 3),
                "topics": _strongest(shared, TOPICS_PER_LINK),
            }
        )
    return links


def _strongest(weights: dict[str, float], limit: int) -> list[str]:
    """The heaviest terms, without words already covered by a chosen pair."""
    chosen: list[str] = []
    for term in sorted(weights, key=lambda t: (-weights[t], t)):
        parts = set(term.split())
        if any(parts & set(other.split()) for other in chosen):
            continue
        chosen.append(term)
        if len(chosen) == limit:
            break
    return chosen
