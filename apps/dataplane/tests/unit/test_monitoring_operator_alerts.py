"""운영 알림(새 고객·아침 한 통)의 고르기·글·중복 방지를 원장 대역으로 고정한다(ADR 0089 결정 10)."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import UTC, date, datetime, timedelta

import pytest

from eatbid.monitoring.operator_alerts import (
    Expiring,
    NewCustomer,
    PassEnd,
    expiring_soon,
    format_morning,
    format_new_customer,
    morning_due_at,
    run_operator_alerts,
)

ORIGIN = "https://eatbid.net"
# 2026-12-09 08:18 KST — 아침 자리 안의 첫 감시 회차다.
아침 = datetime(2026, 12, 8, 23, 18, tzinfo=UTC)
# 2026-12-09 14:03 KST — 아침 자리 밖이다.
오후 = datetime(2026, 12, 9, 5, 3, tzinfo=UTC)


def _customer(workspace_id: int, **overrides: object) -> NewCustomer:
    values: dict[str, object] = {
        "operator_event_id": workspace_id * 10,
        "workspace_id": workspace_id,
        "occurred_at": 아침 - timedelta(hours=3),
        "business_number_prefix": "194",
        "eat_firm_name": "청솔푸드",
        "same_number_workspace_ids": (1,),
    }
    values.update(overrides)
    return NewCustomer(**values)


def _kst_midnight(day: date) -> datetime:
    # 이용권 끝은 KST 자정이다. 2026-12-13 00:00 KST는 12-12 15:00 UTC다.
    return datetime(day.year, day.month, day.day, tzinfo=UTC) - timedelta(hours=9)


@dataclass
class FakeLedger:
    unsent: list[NewCustomer] = field(default_factory=list)
    unhandled: list[NewCustomer] = field(default_factory=list)
    passes: list[PassEnd] = field(default_factory=list)
    morning_already: bool = False
    records: list[dict[str, object]] = field(default_factory=list)
    since_asked: list[datetime] = field(default_factory=list)

    def unsent_new_customers(self, *, since: datetime) -> tuple[NewCustomer, ...]:
        self.since_asked.append(since)
        sent = {
            record["operator_event_id"]
            for record in self.records
            if record["kind"] == "new_customer" and record["ok"]
        }
        return tuple(item for item in self.unsent if item.operator_event_id not in sent)

    def unhandled_new_customers(self, *, registered_before: datetime) -> tuple[NewCustomer, ...]:
        return tuple(item for item in self.unhandled if item.occurred_at <= registered_before)

    def latest_pass_ends(self) -> tuple[PassEnd, ...]:
        return tuple(self.passes)

    def morning_sent_since(self, since: datetime) -> bool:
        return self.morning_already or any(
            record["kind"] == "operator_morning" and record["ok"] for record in self.records
        )

    def record(self, **values: object) -> None:
        self.records.append(values)


def test_새_고객_글은_고객_번호_상호_번호_앞자리_같은_번호와_고객_화면_링크다() -> None:
    assert format_new_customer(_customer(12), origin=ORIGIN) == (
        "새 고객 · 고객 12 · 청솔푸드 · 194-** · 같은 사업자번호: 고객 1\n"
        "https://eatbid.net/admin/customers/12"
    )


def test_상호를_모르고_같은_번호가_없으면_그_자리를_비운다() -> None:
    customer = _customer(12, eat_firm_name=None, same_number_workspace_ids=())
    assert format_new_customer(customer, origin=None) == "새 고객 · 고객 12 · 194-**"


def test_만료일은_끝_전날이고_오늘부터_7일_안만_든다() -> None:
    passes = [
        PassEnd(workspace_id=1, ends_at=_kst_midnight(date(2026, 12, 9)), eat_firm_name="어제 끝"),
        PassEnd(workspace_id=2, ends_at=_kst_midnight(date(2026, 12, 10)), eat_firm_name="오늘 만료"),
        PassEnd(workspace_id=3, ends_at=_kst_midnight(date(2026, 12, 17)), eat_firm_name="7일 뒤 만료"),
        PassEnd(workspace_id=4, ends_at=_kst_midnight(date(2026, 12, 18)), eat_firm_name="8일 뒤 만료"),
        PassEnd(workspace_id=5, ends_at=None, eat_firm_name="해지됨"),
    ]
    assert expiring_soon(passes, now=아침) == (
        Expiring(workspace_id=2, expires_on=date(2026, 12, 9), eat_firm_name="오늘 만료"),
        Expiring(workspace_id=3, expires_on=date(2026, 12, 16), eat_firm_name="7일 뒤 만료"),
    )


def test_아침_한_통은_만료_목록과_처리_안_한_새_고객을_묶는다() -> None:
    text = format_morning(
        [
            Expiring(workspace_id=7, expires_on=date(2026, 12, 12), eat_firm_name="부산 사하식품"),
            Expiring(workspace_id=8, expires_on=date(2026, 12, 14), eat_firm_name=None),
        ],
        [_customer(12)],
        origin=ORIGIN,
    )
    assert text == (
        "만료 7일 전 2곳 · 부산 사하식품 12-12 · 고객 8 12-14\n"
        "https://eatbid.net/admin/customers\n"
        "\n"
        "처리 안 한 새 고객 1곳\n"
        "고객 12 · 청솔푸드 · 194-** · 같은 사업자번호: 고객 1\n"
        "https://eatbid.net/admin/customers/12"
    )


def test_아침에_알릴_것이_없으면_보내지_않는다() -> None:
    assert format_morning([], [], origin=ORIGIN) is None


@pytest.mark.parametrize(
    ("now", "expected"),
    [
        (datetime(2026, 12, 8, 23, 9, tzinfo=UTC), None),  # 08:09 KST
        (datetime(2026, 12, 8, 23, 10, tzinfo=UTC), datetime(2026, 12, 8, 23, 10, tzinfo=UTC)),
        (datetime(2026, 12, 9, 1, 9, tzinfo=UTC), datetime(2026, 12, 8, 23, 10, tzinfo=UTC)),  # 10:09 KST
        (datetime(2026, 12, 9, 1, 10, tzinfo=UTC), None),  # 10:10 KST, 유예 두 시간이 지났다
        (datetime(2026, 12, 9, 11, 18, tzinfo=UTC), None),  # 20:18 KST, 저녁 상태 보고 자리지만 운영 아침은 아니다
    ],
)
def test_아침_자리는_0810부터_두_시간이다(now: datetime, expected: datetime | None) -> None:
    assert morning_due_at(now) == expected


def test_새_고객은_한_번만_보내고_보낸_사건_번호를_원장에_남긴다() -> None:
    ledger = FakeLedger(unsent=[_customer(12)])
    sent: list[str] = []

    first = run_operator_alerts(ledger=ledger, notify=sent.append, origin=ORIGIN, now=오후)
    second = run_operator_alerts(ledger=ledger, notify=sent.append, origin=ORIGIN, now=오후)

    assert first.new_customers == (12,)
    assert second.new_customers == ()
    assert len(sent) == 1
    assert ledger.records == [
        {"kind": "new_customer", "operator_event_id": 120, "sent_at": 오후, "ok": True, "error": None}
    ]
    # 묵은 사건을 한꺼번에 쏟지 않게 7일 안만 묻는다.
    assert ledger.since_asked[0] == 오후 - timedelta(days=7)


def test_보내기에_실패하면_실패_행을_남기고_예외를_올려_다음_회차가_다시_보낸다() -> None:
    ledger = FakeLedger(unsent=[_customer(12)])

    def broken(text: str) -> None:
        raise RuntimeError("텔레그램 응답 없음")

    with pytest.raises(RuntimeError):
        run_operator_alerts(ledger=ledger, notify=broken, origin=ORIGIN, now=오후)

    assert ledger.records[0]["ok"] is False
    assert "텔레그램 응답 없음" in str(ledger.records[0]["error"])
    sent: list[str] = []
    retried = run_operator_alerts(ledger=ledger, notify=sent.append, origin=ORIGIN, now=오후)
    assert retried.new_customers == (12,)


def test_아침_한_통은_아침_자리에서_하루_한_번만_간다() -> None:
    ledger = FakeLedger(
        passes=[PassEnd(workspace_id=7, ends_at=_kst_midnight(date(2026, 12, 13)), eat_firm_name="부산 사하식품")],
        unhandled=[_customer(12)],
    )
    sent: list[str] = []

    afternoon = run_operator_alerts(ledger=ledger, notify=sent.append, origin=ORIGIN, now=오후)
    first = run_operator_alerts(ledger=ledger, notify=sent.append, origin=ORIGIN, now=아침)
    again = run_operator_alerts(
        ledger=ledger, notify=sent.append, origin=ORIGIN, now=아침 + timedelta(minutes=15)
    )

    assert (afternoon.morning_sent, first.morning_sent, again.morning_sent) == (False, True, False)
    assert len(sent) == 1
    assert sent[0].startswith("만료 7일 전 1곳 · 부산 사하식품 12-12")
    assert "처리 안 한 새 고객 1곳" in sent[0]
    assert ledger.records[-1]["kind"] == "operator_morning"
    assert ledger.records[-1]["operator_event_id"] is None


def test_한_시간이_안_된_새_고객은_아침_묶음에_들지_않는다() -> None:
    ledger = FakeLedger(unhandled=[_customer(12, occurred_at=아침 - timedelta(minutes=30))])
    sent: list[str] = []

    result = run_operator_alerts(ledger=ledger, notify=sent.append, origin=ORIGIN, now=아침)

    assert result.morning_sent is False
    assert sent == []
