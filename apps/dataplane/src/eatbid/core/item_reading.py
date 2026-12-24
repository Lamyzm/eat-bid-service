"""모듈 책임: eaT가 자유롭게 적은 글 하나를 낱말 표로만 읽어 품목 원자·확실성·모르는 낱말로 나눈다."""

from __future__ import annotations

from collections.abc import Iterable, Iterator
from dataclasses import dataclass, replace
from functools import lru_cache
from typing import NamedTuple

from eatbid.core.item_words import (
    EXCLUSION_WORDS,
    INSTITUTION_HEADS,
    INSTITUTION_SUFFIXES,
    ITEM_LETTERS,
    ITEM_WORDS,
    ITEMLESS_WORDS,
    LETTER_COMPANIONS,
    LIVESTOCK_GROUP_WORDS,
    NAME_WORDS,
    NEUTRAL_WORDS,
    STANDALONE_ONLY_LETTERS,
    Certainty,
    WordClaim,
)

_OPENING = "([{<〈《「【〔（［"
_CLOSING = ")]}>〉》」】〕）］"
_LIST_MARKS = frozenset(" \t\u00a0,./·ㆍ・‧•&+、，")
_LIVESTOCK_ATOMS = frozenset({"육류", "가금류"})
_LONGEST_WORD = max(len(word) for word in (*ITEM_WORDS, *ITEMLESS_WORDS, *NEUTRAL_WORDS))


@dataclass(frozen=True, slots=True)
class ReadItem:
    """글에서 읽어 낸 품목 하나와 그렇게 읽은 낱말이다."""

    atom: str
    certainty: Certainty
    word: str


@dataclass(frozen=True, slots=True)
class ItemTextReading:
    """글 하나를 읽은 결과다.

    세 칸을 나누는 이유는 못 읽은 까닭이 서로 달라서다. `itemless`는 글이 품목을 말하지 않은 것(`부식 일체`)이고
    `unknown`은 우리 표에 낱말이 없는 것이다. 둘을 합치면 표를 넓혀야 하는지 알 수 없다(AGENTS 3).
    """

    items: tuple[ReadItem, ...]
    itemless: tuple[str, ...]
    unknown: tuple[str, ...]


_NOTHING_READ = ItemTextReading((), (), ())


class _Token(NamedTuple):
    """한글이 이어진 글자 묶음 하나다. `group`은 이 묶음이 든 괄호, `owner`는 그 괄호 바로 앞 묶음의 자리다."""

    text: str
    group: int
    owner: int | None
    joined: bool


@dataclass(frozen=True, slots=True)
class _Word:
    text: str
    claims: tuple[WordClaim, ...]


@dataclass(frozen=True, slots=True)
class _Reading:
    """묶음 하나를 표의 낱말로 덮은 결과다.

    `known`이 거짓이면 표가 이 글자를 다 덮지 못했다. `lone_letter`는 줄임 글자가 하나뿐이라 옆 묶음이 품목일
    때만 읽을 낱말이다(`농, 공산품`의 `농`).
    """

    words: tuple[_Word, ...]
    known: bool
    lone_letter: _Word | None = None


def _tokens(text: str) -> Iterator[_Token]:
    """글자를 한글 묶음으로 나눈다. 숫자·로마자·기호는 경계이고, 목록 기호로 이어졌는지를 함께 남긴다."""
    groups: list[tuple[int, int | None]] = [(0, None)]
    opened = 0
    emitted = 0
    letters: list[str] = []
    joined = False
    for character in [*text, "\n"]:
        if "가" <= character <= "힣":
            letters.append(character)
            continue
        if letters:
            group, owner = groups[-1]
            yield _Token("".join(letters), group, owner, joined)
            emitted += 1
            letters = []
            joined = True
        if character in _OPENING:
            opened += 1
            groups.append((opened, emitted - 1 if joined else None))
            joined = False
        elif character in _CLOSING:
            if len(groups) > 1:
                groups.pop()
            joined = False
        elif character not in _LIST_MARKS and not (character.isascii() and character.isalnum()):
            joined = False


def _word(text: str) -> _Word | None:
    claims = ITEM_WORDS.get(text)
    if claims is not None:
        return _Word(text, claims)
    if text in ITEMLESS_WORDS or text in NEUTRAL_WORDS:
        return _Word(text, ())
    if text in ITEM_LETTERS and text not in STANDALONE_ONLY_LETTERS:
        return _Word(text, ITEM_LETTERS[text])
    return None


def _covered(text: str) -> tuple[_Word, ...] | None:
    """글자를 빈틈없이 덮는 가장 적은 수의 낱말이다. 하나라도 남으면 읽지 않는다.

    일부만 맞는 낱말을 읽지 않는 것이 이 함수의 전부다. `쌀과자`에서 `쌀`만 떼어 곡류로 읽거나 `수산나`에서
    `수산`을 떼면 틀린 품목이 생긴다.
    """
    best: list[tuple[_Word, ...] | None] = [None] * (len(text) + 1)
    best[0] = ()
    for end in range(1, len(text) + 1):
        for start in range(max(0, end - _LONGEST_WORD), end):
            head = best[start]
            word = _word(text[start:end]) if head is not None else None
            if head is None or word is None:
                continue
            current = best[end]
            if current is None or len(head) + 1 < len(current):
                best[end] = (*head, word)
    return best[len(text)]


def _lone_letter(words: tuple[_Word, ...]) -> _Word | None:
    items = [word for word in words if word.claims]
    return items[0] if len(items) == 1 and items[0].text in ITEM_LETTERS else None


@lru_cache(maxsize=65_536)
def _read_token(text: str) -> _Reading:
    """묶음 하나를 읽는다. 표로 다 덮이지 않으면 학교·기관 이름을 떼고 남은 글자만 다시 본다."""
    if text in ITEM_LETTERS:
        return _Reading((), True, _Word(text, ITEM_LETTERS[text]))
    words = _covered(text)
    if words is not None:
        letter = _lone_letter(words)
        if letter is None:
            return _Reading(words, True)
        if all(word is letter or word.text in LETTER_COMPANIONS for word in words):
            return _Reading((), True, letter)
    for end in range(len(text), 0, -1):
        if not _ends_as_institution(text[:end]):
            continue
        rest = _covered(text[end:])
        if rest is not None and _lone_letter(rest) is None:
            return _Reading(rest, True)
    return _Reading((), False)


def _ends_as_institution(text: str) -> bool:
    return any(
        text.endswith(suffix) and (len(suffix) > 1 or len(text) > 1)
        for suffix in INSTITUTION_SUFFIXES
    )


def _apply_exclusion(words: list[tuple[_Word, ...]], tokens: tuple[_Token, ...]) -> frozenset[str]:
    """`제외` 앞에 적힌 품목 낱말을 지우고, 지운 품목 원자를 돌려준다."""
    dropped: set[str] = set()
    for index, token in enumerate(tokens):
        position = next((i for i, word in enumerate(words[index]) if word.text in EXCLUSION_WORDS), None)
        if position is None:
            continue
        dropped.update(claim.atom for word in words[index][:position] for claim in word.claims)
        had_own = any(word.claims for word in words[index][:position])
        words[index] = words[index][position:]
        # 괄호 안이면 그 괄호의 앞 낱말을 모두, 괄호 밖이면 바로 앞 낱말만 뺀다. 괄호 밖 목록은 어디까지
        # 빼라는 말인지 알 수 없어서 가장 좁게 읽는다.
        previous = range(index - 1, -1, -1)
        for before in previous:
            if tokens[before].group != token.group or (token.group == 0 and had_own):
                break
            dropped.update(claim.atom for word in words[before] for claim in word.claims)
            words[before] = tuple(word for word in words[before] if not word.claims)
            if token.group == 0:
                break
    return frozenset(dropped)


def _narrow_livestock(words: list[tuple[_Word, ...]], tokens: tuple[_Token, ...]) -> None:
    """괄호로 묶인 두 낱말 가운데 구체적인 쪽만 남긴다. `축산물(닭,오리)`와 `가금류(축산물B)`는 둘 다 가금류다."""
    for index, token_words in enumerate(words):
        inside = [inner for inner, token in enumerate(tokens) if token.owner == index]
        inside_words = [word for inner in inside for word in words[inner]]
        if any(word.text == "포함" for word in inside_words):
            continue
        if _names_group(token_words) and _names_specific(inside_words):
            words[index] = _without_group(token_words)
        elif _names_specific(token_words) and _names_group(inside_words):
            for inner in inside:
                words[inner] = _without_group(words[inner])


def _names_group(words: Iterable[_Word]) -> bool:
    return any(word.text in LIVESTOCK_GROUP_WORDS for word in words)


def _names_specific(words: Iterable[_Word]) -> bool:
    return any(
        claim.certainty == "named" and claim.atom in _LIVESTOCK_ATOMS
        for word in words
        if word.text not in LIVESTOCK_GROUP_WORDS
        for claim in word.claims
    )


def _without_group(words: tuple[_Word, ...]) -> tuple[_Word, ...]:
    return tuple(
        replace(word, claims=()) if word.text in LIVESTOCK_GROUP_WORDS else word for word in words
    )


def read_item_text(text: str | None) -> ItemTextReading:
    """글 하나에서 품목을 읽는다. 읽을 낱말이 없으면 빈 결과이며 그것은 실패가 아니라 `모름`이다."""
    if not text:
        return _NOTHING_READ
    tokens = tuple(_tokens(text))
    readings = [_read_token(token.text) for token in tokens]
    words = [reading.words for reading in readings]
    for index, token in enumerate(tokens):
        following = tokens[index + 1] if index + 1 < len(tokens) else None
        # 학교 이름을 띄어 쓴 `공산 초등학교`의 `공산`은 이름이다. `농산물 초등학교`처럼 이름일 수 없는 낱말은 품목으로 둔다.
        if (
            token.text in NAME_WORDS
            and following is not None
            and following.joined
            and following.text in INSTITUTION_HEADS
        ):
            words[index] = ()
    for index, reading in enumerate(readings):
        letter = reading.lone_letter
        if letter is None:
            continue
        before = index > 0 and tokens[index].joined and _names_item(readings[index - 1])
        after = index + 1 < len(tokens) and tokens[index + 1].joined and _names_item(readings[index + 1])
        if before or after:
            words[index] = (letter,)
    # 회차 요약은 build마다 백만 건 넘게 읽는다. 해당하는 글자나 괄호가 없는 글은 아래 두 단계가 바꿀 것이 없다.
    dropped = _apply_exclusion(words, tokens) if any(word in text for word in EXCLUSION_WORDS) else frozenset()
    if any(token.owner is not None for token in tokens):
        _narrow_livestock(words, tokens)
    return ItemTextReading(
        items=_items(words, dropped),
        itemless=_unique(word.text for group in words for word in group if word.text in ITEMLESS_WORDS),
        unknown=_unique(
            token.text for token, reading in zip(tokens, readings, strict=True) if not reading.known
        ),
    )


def _names_item(reading: _Reading) -> bool:
    return reading.lone_letter is not None or any(word.claims for word in reading.words)


def _items(words: list[tuple[_Word, ...]], dropped: frozenset[str]) -> tuple[ReadItem, ...]:
    """원자마다 가장 확실한 낱말 하나를 남긴다. 적힌 순서를 지켜 화면이 원문과 같은 순서로 보이게 한다."""
    found: dict[str, ReadItem] = {}
    for group in words:
        for word in group:
            for claim in word.claims:
                if claim.certainty == "possible" and claim.atom in dropped:
                    continue
                current = found.get(claim.atom)
                if current is None or (current.certainty == "possible" and claim.certainty == "named"):
                    found[claim.atom] = ReadItem(claim.atom, claim.certainty, word.text)
    return tuple(found.values())


def _unique(values: Iterable[str]) -> tuple[str, ...]:
    return tuple(dict.fromkeys(values))
