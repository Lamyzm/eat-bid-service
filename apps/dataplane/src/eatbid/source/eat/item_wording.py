"""모듈 책임: 품목 칸 밖에서 품목을 적은 두 칸의 글자를 해석 없이 정규화 블록으로 옮긴다(ADR 0138 결정 7).

품목 내역(`ds_itemList`)은 품의 한 건의 요약 한 줄이고, 공동구매 줄(`ds_schList`)은 참여 학교마다 한 줄이다. 둘 다 없는
공고가 정상으로 있고 `docs/AUDIT-SOURCE.md`는 여기 코드(`MLFD_CLASS_CD`)를 품목 분류로 쓸 수 없다고 판정했다. 그래서 코드가
아니라 이름만 가져오고, 이 칸 때문에 공고 하나를 격리하지 않는다.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Final

from eatbid.generated.ingestion_v2 import (
    GroupPurchaseItemLabel,
    NormalizedItemWording,
    PurchaseLineLabel,
)
from eatbid.source.eat.xml import ParsedNexacro

# 정규화 계약(`NormalizedItemWording`)이 정한 글자 길이와 개수의 상한이다.
_MAX_LABEL_LENGTH: Final = 512
_MAX_LABELS: Final = 512


def parse_item_wording(
    parsed: ParsedNexacro, *, notes: list[str]
) -> NormalizedItemWording:
    """두 칸의 글자를 계약 모양으로 싣는다. dataset이 없거나 칸이 비면 빈 목록이며 그것은 "보았으나 없음"이다."""
    return NormalizedItemWording(
        purchase_line_labels=[
            PurchaseLineLabel(label)
            for label in _distinct_labels(parsed, "ds_itemList", "MLFD_CLASS_NM", notes)
        ],
        group_purchase_item_labels=[
            GroupPurchaseItemLabel(label)
            for label in _distinct_labels(parsed, "ds_schList", "ITEM_GB_NM", notes)
        ],
    )


def _distinct_labels(
    parsed: ParsedNexacro, dataset: str, column: str, notes: list[str]
) -> list[str]:
    """원천 순서대로 글자를 모으되 같은 글자는 한 번만 싣는다.

    공동구매는 학교 수만큼 같은 품목을 되풀이해 적는다. 어느 학교가 적었는지는 품목을 읽는 데 쓰지 않고 원문에 그대로
    남는다. 상한을 넘는 글자는 버리고 사유를 남긴다. 품목 글자 하나 때문에 공고를 격리하면 그 회차 전체의 발행이 멈춘다.
    """
    labels: dict[str, None] = {}
    for row in parsed.datasets.get(dataset, ()):
        label = _label(row, column)
        if label is None or label in labels:
            continue
        if len(label) > _MAX_LABEL_LENGTH or len(labels) == _MAX_LABELS:
            notes.append(f"{dataset}.{column} over the contract limit was not carried")
            continue
        labels[label] = None
    return list(labels)


def _label(row: Mapping[str, str], column: str) -> str | None:
    """공백뿐인 칸은 적은 글자가 없는 칸이다. 글자가 있으면 다듬지 않고 원문 그대로 돌려준다."""
    value = row.get(column, "")
    return value if value.strip() else None
