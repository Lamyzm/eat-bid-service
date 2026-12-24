"""낱말 표와 버전의 짝, 그리고 표가 스스로 어긋나지 않는지 검증한다."""

from __future__ import annotations

import hashlib
import json

from eatbid.core import item_words
from eatbid.source.eat.code_schemes import AUCTION_ITEM_ATOMS

# 표를 고치면 이 지문이 달라진다. 지문만 고치지 말고 `ITEM_WORDS_VERSION`을 올리고 정확도를 다시 잰 뒤
# (scripts/measure_item_reading.py) 새 버전 줄을 더한다. 이미 공개된 build의 품목이 어느 표에서 나왔는지는 버전만 말한다.
_FINGERPRINTS = {"item-words-1": "d6c219aed18dbd4376322b047bda4d5bdb8ab6dd8f5de411b86694daf207b530"}


def _fingerprint() -> str:
    def claims(table: dict[str, tuple[item_words.WordClaim, ...]]) -> dict[str, list[list[str]]]:
        return {
            word: [[claim.atom, claim.certainty] for claim in table[word]] for word in sorted(table)
        }

    table = {
        "words": claims(item_words.ITEM_WORDS),
        "letters": claims(item_words.ITEM_LETTERS),
        **{
            name: sorted(getattr(item_words, name))
            for name in (
                "LIVESTOCK_GROUP_WORDS",
                "STANDALONE_ONLY_LETTERS",
                "ITEMLESS_WORDS",
                "NEUTRAL_WORDS",
                "EXCLUSION_WORDS",
                "INSTITUTION_SUFFIXES",
                "NAME_WORDS",
                "INSTITUTION_HEADS",
                "LETTER_COMPANIONS",
            )
        },
    }
    return hashlib.sha256(
        json.dumps(table, ensure_ascii=False, sort_keys=True).encode()
    ).hexdigest()


def test_표를_고치면_버전도_함께_올려야_한다() -> None:
    assert _FINGERPRINTS[item_words.ITEM_WORDS_VERSION] == _fingerprint()


def test_표가_가리키는_품목은_모두_eaT_품목_어휘다() -> None:
    claimed = {
        claim.atom
        for table in (item_words.ITEM_WORDS, item_words.ITEM_LETTERS)
        for claims in table.values()
        for claim in claims
    }

    assert claimed == set(AUCTION_ITEM_ATOMS)


def test_eaT_품목_이름은_표에서도_그_품목으로_읽힌다() -> None:
    for atom in AUCTION_ITEM_ATOMS:
        named = {claim.atom for claim in item_words.ITEM_WORDS[atom] if claim.certainty == "named"}
        assert named == {atom}


def test_한_낱말이_품목이면서_품목_없는_말일_수_없다() -> None:
    items = set(item_words.ITEM_WORDS)

    assert not items & item_words.ITEMLESS_WORDS
    assert not items & item_words.NEUTRAL_WORDS
    assert not item_words.ITEMLESS_WORDS & item_words.NEUTRAL_WORDS
