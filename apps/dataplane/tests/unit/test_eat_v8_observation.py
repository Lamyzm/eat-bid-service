"""parser `eat-v8`이 더 읽는 두 관측을 원문 XML에서 정규화 기록까지 검증한다: 실제 개찰 시각과 품목 칸 밖의 품목 글자(#1311).

학교 이름과 번호는 지어냈다. dataset과 column의 꼴은 실제 응답에서 옮긴 fixture가 갖는다.
"""

from __future__ import annotations

from pathlib import Path

import pytest

from eatbid.generated.ingestion_v2 import EatbidIngestionAuctionV2
from eatbid.source.eat.normalize import (
    NormalizedDetail,
    canonical_payload,
    normalize_bid_detail_payload,
)

FIXTURES = Path(__file__).parents[1] / "fixtures" / "eat"
PURCHASE_LINE = (FIXTURES / "bid-detail-purchase-line.xml").read_bytes()
GROUP_PURCHASE = (FIXTURES / "bid-detail-group-purchase.xml").read_bytes()

ACTUAL_CELL = '<Col id="RL_OPNG_HR">20240306104512000</Col>'
ACTUAL_COLUMN = '<Column id="RL_OPNG_HR" type="datetime" size="17"/>'
LINE_CELL = '<Col id="MLFD_CLASS_NM">농,공산품</Col>'


def _replace(payload: bytes, before: str, after: str) -> bytes:
    """바꿀 자리가 정확히 하나일 때만 바꾼다. fixture가 달라져 치환이 헛돌면 시험이 옛 값을 보고 통과한다."""
    assert payload.count(before.encode()) == 1, before
    return payload.replace(before.encode(), after.encode())


def _detail(payload: bytes, *, parser_version: str = "eat-v8") -> NormalizedDetail:
    return normalize_bid_detail_payload(
        payload, external_bid_id="5000001", parser_version=parser_version
    )


def _record(payload: bytes) -> EatbidIngestionAuctionV2:
    record = _detail(payload).record
    assert isinstance(record, EatbidIngestionAuctionV2)
    return record


def _with_actual(value: str) -> bytes:
    return _replace(PURCHASE_LINE, ACTUAL_CELL, f'<Col id="RL_OPNG_HR">{value}</Col>')


def test_실제_개찰_시각을_예정_시각과_따로_싣는다() -> None:
    schedule = _record(PURCHASE_LINE).schedule

    # 서울 10시 30분 예정, 10시 45분 12초 실제다.
    assert schedule.opened_at is not None
    assert schedule.opened_at.root == "2024-03-06T01:30:00Z"
    assert schedule.actual_opened_at is not None
    assert schedule.actual_opened_at.root == "2024-03-06T01:45:12Z"


def test_eat_v8은_새_관측을_싣고_eat_v7은_키를_만들지_않는다() -> None:
    """옛 version이 키를 만들면 봉인된 v7 payload의 바이트가 바뀐다(ADR 0038)."""
    v7 = canonical_payload(_detail(PURCHASE_LINE, parser_version="eat-v7").record)
    v8 = canonical_payload(_record(PURCHASE_LINE))

    assert b"actualOpenedAt" not in v7
    assert b"itemWording" not in v7
    assert b'"actualOpenedAt":"2024-03-06T01:45:12Z"' in v8
    assert (
        '"itemWording":{"groupPurchaseItemLabels":[],"purchaseLineLabels":["농,공산품"]}'.encode()
        in v8
    )
    # 앞 version의 관측도 계속 싣는다. 떨어뜨리면 재처리가 사실을 잃는다.
    for key in (b"eligibilityAreas", b"soloBidMethod", b"changeKind", b"mainItemRestriction"):
        assert key in v7
        assert key in v8
    assert b"postedAt" in v8


@pytest.mark.parametrize(
    "payload",
    [
        pytest.param(_with_actual(""), id="빈-칸"),
        pytest.param(_replace(PURCHASE_LINE, ACTUAL_CELL, ""), id="행에-칸이-없음"),
        pytest.param(
            _replace(_replace(PURCHASE_LINE, ACTUAL_CELL, ""), ACTUAL_COLUMN, ""),
            id="열이-없는-옛-원문",
        ),
    ],
)
def test_실제_개찰_시각이_없는_공고는_사유_없이_null이다(payload: bytes) -> None:
    """빈 칸은 "보았으나 없음"이다. 개찰 전 공고가 이렇게 오면 사유를 남길 때마다 정상 공고의 경고가 쌓인다."""
    detail = _detail(payload)

    assert b'"actualOpenedAt":null' in canonical_payload(detail.record)
    assert detail.tolerated == ()


@pytest.mark.parametrize(
    "value",
    [
        "2024-03-06 10:45:12",
        "20240306",
        "20241306104512000",
        "00000000000000000",
        "개찰완료",
        " ",
        # 꼴은 맞지만 시각 없음을 적은 채움 값이다. 첫째는 UTC로 옮기다 `OverflowError`가 난다.
        "00010101000000000",
        "00010101090000000",
        "99991231235959000",
    ],
)
def test_읽지_못하는_실제_개찰_시각은_공고를_격리하지_않고_사유를_남긴다(value: str) -> None:
    detail = _detail(_with_actual(value))

    assert isinstance(detail.record, EatbidIngestionAuctionV2)
    assert detail.record.schedule.actual_opened_at is None
    # 예정 시각으로 대신 채우지 않는다. 채우면 "예정대로 열렸다"는 없는 관측이 생긴다.
    assert detail.record.schedule.opened_at is not None
    assert len(detail.tolerated) == 1
    assert "RL_OPNG_HR" in detail.tolerated[0]


def test_공동구매는_학교_줄이_적은_품목_글자를_원문_그대로_한_번씩_싣는다() -> None:
    wording = _record(GROUP_PURCHASE).item_wording

    assert wording is not None
    # 같은 글자는 한 번만, 품목을 비운 학교 줄은 건너뛴다.
    assert [label.root for label in wording.group_purchase_item_labels] == [
        "농산물, 수산물, 육류",
        "육류, 가금류",
    ]
    assert wording.purchase_line_labels == []


def test_품목_내역과_학교_줄이_모두_없는_공고는_보았으나_없음으로_남는다() -> None:
    start = PURCHASE_LINE.index(b'  <Dataset id="ds_itemList">')
    end = PURCHASE_LINE.index(b"</Dataset>", start) + len(b"</Dataset>")

    record = _record(PURCHASE_LINE[:start] + PURCHASE_LINE[end:])

    assert (
        b'"itemWording":{"groupPurchaseItemLabels":[],"purchaseLineLabels":[]}'
        in canonical_payload(record)
    )


@pytest.mark.parametrize("line", ["", "   ", "가" * 513])
def test_빈_칸이나_너무_긴_품목_글자는_공고를_격리하지_않는다(line: str) -> None:
    detail = _detail(
        _replace(PURCHASE_LINE, LINE_CELL, f'<Col id="MLFD_CLASS_NM">{line}</Col>')
    )

    assert isinstance(detail.record, EatbidIngestionAuctionV2)
    assert detail.record.item_wording is not None
    assert detail.record.item_wording.purchase_line_labels == []
    # 버린 글자는 기록을 남기고, 빈 칸은 정상이라 남기지 않는다.
    assert len(detail.tolerated) == (1 if len(line) > 512 else 0)
