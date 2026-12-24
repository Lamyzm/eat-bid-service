"""모듈 책임: eaT 품목 칸이 말하지 않은 공고의 품목을 품목 칸의 옛 낱말과 제목 가운데 어디서 읽을지 정한다(ADR 0138 결정 5·6)."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

from eatbid.core.auction_items import read_item_label
from eatbid.core.item_reading import ReadItem, read_item_text

type ItemSource = Literal["item-field", "title"]
"""품목을 읽은 칸이다. `packages/db`의 `ITEM_READING_SOURCES`와 같은 값이며 표의 check가 어긋난 값을 거절한다."""


@dataclass(frozen=True, slots=True)
class NoticeItemReading:
    """공고 하나에서 읽어 낸 품목이다. eaT 품목 칸이 이미 말한 품목은 싣지 않는다.

    `unknown`은 표를 넓힐 때 볼 낱말이다. 제목의 낱말은 끝내 못 읽은 공고에서만 담는다. 제목에는 학교·지역 이름이 늘
    섞여 있어 다 담으면 새 품목 낱말을 찾을 수 없다.
    """

    source: ItemSource | None
    items: tuple[ReadItem, ...]
    unknown: tuple[str, ...]


def read_notice_items(*, item_label: str | None, title: str | None) -> NoticeItemReading:
    """eaT 품목 칸이 말하지 않은 품목을 읽는다. 끝내 못 읽으면 `source`가 없고 그것은 `모름`이다."""
    official = read_item_label(item_label)
    leftover = read_item_text(" , ".join(official.unmapped))
    supplement = tuple(item for item in leftover.items if item.atom not in official.atoms)
    if official.atoms or supplement:
        # 품목 칸이 하나라도 말했으면 그 칸이 답이다. 제목으로 넓히면 eaT가 고르지 않은 품목이 붙는다.
        return NoticeItemReading("item-field" if supplement else None, supplement, leftover.unknown)
    from_title = read_item_text(title)
    if from_title.items:
        return NoticeItemReading("title", from_title.items, leftover.unknown)
    return NoticeItemReading(None, (), tuple(dict.fromkeys((*leftover.unknown, *from_title.unknown))))
