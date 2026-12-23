"""eaT 글 한 줄을 낱말 표로 읽는 규칙을 원문에서 본 꼴로 검증한다. 학교·기관 이름은 지어냈다."""

from __future__ import annotations

import pytest

from eatbid.core.item_reading import read_item_text


def _read(text: str | None) -> dict[str, str]:
    return {item.atom: item.certainty for item in read_item_text(text).items}


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("농산물", {"농산물": "named"}),
        ("농,공산품", {"농산물": "named", "가공식품": "named"}),
        ("농·공산품", {"농산물": "named", "가공식품": "named"}),
        ("농수공산품", {"농산물": "named", "수산물": "named", "가공식품": "named"}),
        ("김치류, 공산품", {"김치류": "named", "가공식품": "named"}),
        ("수산물(냉동)", {"수산물": "named"}),
        ("친환경쌀", {"곡류": "named"}),
        ("우유", {"우유류": "named"}),
    ],
)
def test_품목_내역의_흔한_꼴을_읽는다(text: str, expected: dict[str, str]) -> None:
    assert _read(text) == expected


@pytest.mark.parametrize("text", ["축산물", "축산", "육류", "축산물(돼지, 닭 포함)"])
def test_축산물은_육류이고_가금류가_섞일_수_있다(text: str) -> None:
    reading = _read(text)

    assert reading["육류"] == "named"
    assert "가금류" in reading


def test_농수축산물은_세_품목을_말하고_가금류는_섞일_수_있음이다() -> None:
    assert _read("농수축산물") == {
        "농산물": "named",
        "수산물": "named",
        "육류": "named",
        "가금류": "possible",
    }


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("축산물(닭,오리)", {"가금류": "named"}),
        ("가금류(축산물B)", {"가금류": "named"}),
        ("축산물(돼지고기)", {"육류": "named"}),
        ("돼지고기", {"육류": "named"}),
    ],
)
def test_글이_고기_종류를_좁히면_좁힌_대로_읽는다(text: str, expected: dict[str, str]) -> None:
    assert _read(text) == expected


@pytest.mark.parametrize("text", ["부식 일체", "부식", "학교급식 식재료 구매", "식품종합"])
def test_품목을_말하지_않는_글은_모름이고_낱말_부족으로_세지_않는다(text: str) -> None:
    reading = read_item_text(text)

    assert reading.items == ()
    assert reading.itemless
    assert reading.unknown == ()


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("수산초등학교 7월 급식 농산물 구입", {"농산물": "named"}),
        ("공산 초등학교 9월 학교급식 김치류 구매", {"김치류": "named"}),
        ("수산 유치원 3월 부식 구입", {}),
        ("수곡 어린이집 급식 식재료", {}),
        ("김치수산초 급식용 우유", {"우유류": "named"}),
        ("축산고등학교 10월 급식 식재료", {}),
        ("12일(수) 급식 식재료 입찰", {}),
        ("소액수의 견적제출 안내 공고", {}),
    ],
)
def test_학교_이름과_요일에_든_글자는_품목으로_읽지_않는다(
    text: str, expected: dict[str, str]
) -> None:
    assert _read(text) == expected


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        (
            "가온중학교 2026년 7월 학교급식 식재료(농산물, 공산품) 구매 입찰 공고",
            {"농산물": "named", "가공식품": "named"},
        ),
        (
            "2026. 9월 나래고 급식용축산물구입 전자입찰",
            {"육류": "named", "가금류": "possible"},
        ),
        ("[긴급] 다솜유치원 8~9월분 수산물 단가계약", {"수산물": "named"}),
        # `중`은 중학교가 아니라 중식이고, `농산물`은 학교 이름일 수 없다.
        ("가온여자고등학교 4월 공산 중,석식 소액수의", {"가공식품": "named"}),
        ("농산물 초등학교 급식 구매", {"농산물": "named"}),
    ],
)
def test_제목에서_학교_이름과_절차_낱말을_지나_품목만_읽는다(
    text: str, expected: dict[str, str]
) -> None:
    assert _read(text) == expected


def test_제외한다고_적은_품목은_빼고_읽는다() -> None:
    assert _read("농산물(김치류 제외)") == {"농산물": "named"}


def test_표에_없는_낱말은_일부만_떼어_읽지_않고_모르는_낱말로_남긴다() -> None:
    reading = read_item_text("쌀과자봉지 납품")

    assert reading.items == ()
    assert reading.unknown == ("쌀과자봉지",)


def test_모르는_낱말이_섞여도_아는_품목은_읽는다() -> None:
    reading = read_item_text("농산물, 소채모음")

    assert [item.atom for item in reading.items] == ["농산물"]
    assert reading.unknown == ("소채모음",)


def test_읽은_낱말을_원문_글자_그대로_남긴다() -> None:
    assert [(item.atom, item.word) for item in read_item_text("농,공산품").items] == [
        ("농산물", "농"),
        ("가공식품", "공산품"),
    ]


@pytest.mark.parametrize("text", [None, "", "2026-07", "()"])
def test_글이_없거나_한글이_없으면_빈_결과다(text: str | None) -> None:
    reading = read_item_text(text)

    assert (reading.items, reading.itemless, reading.unknown) == ((), (), ())
