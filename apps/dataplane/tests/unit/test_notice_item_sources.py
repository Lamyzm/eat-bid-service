"""공고 하나의 품목을 어느 칸에서 읽는지 검증한다: eaT 품목 칸 → 품목 칸의 옛 낱말 → 제목(ADR 0135 결정 5·6).

글 하나를 어떻게 읽는지는 `test_item_reading`이 본다. 학교 이름은 지어냈다.
"""

from __future__ import annotations

import pytest

from eatbid.core.notice_items import NoticeItemReading, read_notice_items


def _items(reading: NoticeItemReading) -> dict[str, str]:
    return {item.atom: item.certainty for item in reading.items}


def test_품목_칸이_빈_공고는_제목에서_읽는다() -> None:
    reading = read_notice_items(item_label=None, title="2024년 3월 가온중학교 급식용 농·공산품 구매")

    assert reading.source == "title"
    assert _items(reading) == {"농산물": "named", "가공식품": "named"}


@pytest.mark.parametrize(
    ("title", "expected"),
    [
        ("가온중학교 3월 축산물 구매", {"육류": "named", "가금류": "possible"}),
        (
            "가온중학교 3월 농수축산물 구매",
            {"농산물": "named", "수산물": "named", "육류": "named", "가금류": "possible"},
        ),
    ],
)
def test_묶음_낱말은_확실한_품목과_섞일_수_있는_품목을_나눠_싣는다(
    title: str, expected: dict[str, str]
) -> None:
    assert _items(read_notice_items(item_label=None, title=title)) == expected


@pytest.mark.parametrize("title", ["2024년 3월 가온중학교 부식 일체 구입", None])
def test_제목이_품목을_말하지_않으면_모름이다(title: str | None) -> None:
    assert read_notice_items(item_label=None, title=title) == NoticeItemReading(None, (), ())


@pytest.mark.parametrize(
    ("title", "expected"),
    [
        ("수산초등학교 3월 급식용 공산품 구입", {"가공식품": "named"}),
        ("육곡초등학교 3월 급식 식재료 구입", {}),
    ],
)
def test_학교_이름에_든_글자는_품목이_아니다(title: str, expected: dict[str, str]) -> None:
    assert _items(read_notice_items(item_label=None, title=title)) == expected


def test_eaT_품목_칸이_말한_공고는_제목으로_넓히지_않는다() -> None:
    reading = read_notice_items(item_label="농산물, 육류", title="가온중학교 3월 수산물 구매")

    assert reading == NoticeItemReading(None, (), ())


def test_품목_칸의_옛_낱말은_품목_칸을_출처로_읽는다() -> None:
    reading = read_notice_items(item_label="농산물, 축산물", title="가온중학교 3월 수산물 구매")

    assert reading.source == "item-field"
    # `농산물`은 eaT 품목이라 이미 다리표에 있다. 읽은 품목에는 옛 낱말이 말한 것만 남는다.
    assert _items(reading) == {"육류": "named", "가금류": "possible"}


def test_품목이_아닌_옛_낱말만_있으면_제목을_읽는다() -> None:
    reading = read_notice_items(item_label="친환경", title="가온중학교 3월 공산품 구매")

    assert reading.source == "title"
    assert _items(reading) == {"가공식품": "named"}


def test_표에_없는_제목의_낱말은_끝내_못_읽은_공고에서만_센다() -> None:
    read = read_notice_items(item_label=None, title="가온중학교 꿀단지, 공산품 구매")
    unread = read_notice_items(item_label=None, title="가온중학교 꿀단지 구매")

    assert (read.source, read.unknown) == ("title", ())
    assert unread.source is None
    assert "꿀단지" in unread.unknown
