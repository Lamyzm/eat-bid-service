"""모듈 책임: 서버가 쓰기 거래 안에서 굳혀 둔 운영 사건(`app.operator_event`)을 읽어 운영자 알림(새 고객·아침 한 통)을 감시 텔레그램 통로로 보낸다.

왜 감시가 보내는가: 서버는 텔레그램 토큰도 스케줄러도 갖지 않는다(AGENTS 9, ADR 0089 결정 10). 15분 감시 CronWorkflow가 이미 토큰과 주기를 갖고
있고, 보낸 통의 원장(`monitoring.notification`)도 거기 있다. 같은 사건을 두 번 보내지 않는 근거는 그 원장의 `operator_event_id`다.

왜 사건 줄만 읽는가: dataplane 역할은 `app`에서 이 표 하나만 SELECT한다. 보낼 사실(번호 앞자리·eaT 상호·같은 번호 계정·이용권 끝)은 서버가
쓰는 순간 그 줄에 담았다. 사용자가 넣은 글·Google 이름·메일은 그 줄에 없으므로 이 모듈이 실수로 실을 길도 없다.
"""

from __future__ import annotations

from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from typing import Any, Protocol

from .notify import truncate
from .report_schedule import MORNING, REPORT_GRACE, SEOUL

Query = Callable[[str, Mapping[str, Any]], Sequence[Mapping[str, Any]]]
Mutate = Callable[[str, Mapping[str, Any]], Sequence[Mapping[str, Any]]]
Notifier = Callable[[str], None]

NEW_CUSTOMER_KIND = "new_customer"
MORNING_KIND = "operator_morning"

NEW_CUSTOMER_LOOKBACK = timedelta(days=7)
"""이보다 오래된 새 고객 사건은 즉시 알림으로 보내지 않는다. 감시가 며칠 죽었다 살아나도 묵은 사건이 한꺼번에 쏟아지지 않게 한다 — 처리 안 한
새 고객은 어차피 아침 한 통이 매일 다시 든다."""

UNHANDLED_AFTER = timedelta(hours=1)
"""새 고객을 이만큼 처리하지 않으면 아침 한 통에 다시 든다(`docs/product/admin-area.md` §5)."""

EXPIRY_NOTICE_DAYS = 7
"""만료일까지 남은 날이 이 안이면 아침 한 통에 든다(ADR 0089 사용자 결정 C)."""


@dataclass(frozen=True)
class NewCustomer:
    operator_event_id: int
    workspace_id: int
    occurred_at: datetime
    business_number_prefix: str
    eat_firm_name: str | None
    same_number_workspace_ids: tuple[int, ...]


@dataclass(frozen=True)
class PassEnd:
    """계정마다 가장 최근 이용권 사건이 말하는 그때의 끝. 끝이 비어 있으면 살아 있는 기간이 없다."""

    workspace_id: int
    ends_at: datetime | None
    eat_firm_name: str | None


@dataclass(frozen=True)
class Expiring:
    workspace_id: int
    expires_on: date
    eat_firm_name: str | None


@dataclass(frozen=True)
class OperatorAlertResult:
    new_customers: tuple[int, ...] = ()
    """이번 회차에 새 고객 알림을 보낸 고객 번호."""
    morning_sent: bool = False


_NEW_CUSTOMERS = """
    select event.operator_event_id, event.workspace_id, event.occurred_at, event.business_number_prefix,
           event.eat_firm_name, event.same_number_workspace_ids
      from app.operator_event event
     where event.kind = 'customer_registered'
       and event.occurred_at >= %(since)s
       and not exists (
             select 1 from monitoring.notification sent
              where sent.environment = %(environment)s
                and sent.kind = 'new_customer'
                and sent.operator_event_id = event.operator_event_id
                and sent.ok
           )
     order by event.occurred_at, event.operator_event_id
"""

_UNHANDLED = """
    select event.operator_event_id, event.workspace_id, event.occurred_at, event.business_number_prefix,
           event.eat_firm_name, event.same_number_workspace_ids
      from app.operator_event event
     where event.kind = 'customer_registered'
       and event.occurred_at <= %(registered_before)s
       and not exists (
             select 1 from app.operator_event handled
              where handled.workspace_id = event.workspace_id
                and handled.kind in ('account_pass_changed', 'customer_dismissed')
           )
     order by event.occurred_at, event.operator_event_id
"""

# 이용권 사건에 상호가 비었으면 그 계정의 새 고객 사건이 담은 상호로 물러선다. 둘 다 비면 고객 번호로 부른다.
_LATEST_PASS_ENDS = """
    select latest.workspace_id, latest.account_pass_ends_at,
           coalesce(latest.eat_firm_name, registered.eat_firm_name) as eat_firm_name
      from (
            select distinct on (workspace_id) workspace_id, account_pass_ends_at, eat_firm_name
              from app.operator_event
             where kind = 'account_pass_changed'
             order by workspace_id, occurred_at desc, operator_event_id desc
           ) latest
      left join app.operator_event registered
        on registered.workspace_id = latest.workspace_id and registered.kind = 'customer_registered'
"""

_MORNING_SENT_SINCE = """
    select count(*) as sent
      from monitoring.notification
     where environment = %(environment)s and kind = 'operator_morning' and ok and sent_at >= %(since)s
"""

_RECORD = """
    insert into monitoring.notification (environment, violation_id, kind, sent_at, ok, error, operator_event_id)
    values (%(environment)s, null, %(kind)s, %(sent_at)s, %(ok)s, %(error)s, %(operator_event_id)s)
"""


def _new_customer(row: Mapping[str, Any]) -> NewCustomer:
    return NewCustomer(
        operator_event_id=int(row["operator_event_id"]),
        workspace_id=int(row["workspace_id"]),
        occurred_at=row["occurred_at"],
        business_number_prefix=str(row["business_number_prefix"]),
        eat_firm_name=row["eat_firm_name"],
        same_number_workspace_ids=tuple(
            int(value) for value in row["same_number_workspace_ids"] or ()
        ),
    )


def morning_due_at(now: datetime) -> datetime | None:
    """지금 회차가 아침 한 통을 보낼 자리면 그 기준 시각(오늘 08:10 KST). 상태 보고의 아침 자리와 같은 시각·유예를 쓴다 — 아침에 휴대폰을
    여는 사람에게 두 통이 같은 때 닿게 한다."""
    local = now.astimezone(SEOUL)
    due = datetime.combine(local.date(), MORNING, tzinfo=SEOUL)
    if due <= local < due + REPORT_GRACE:
        return due.astimezone(UTC)
    return None


def expiring_soon(passes: Sequence[PassEnd], *, now: datetime) -> tuple[Expiring, ...]:
    """만료일이 오늘부터 7일 안인 계정. 만료일은 끝(KST 자정) − 1일이다(`account_pass`와 같은 읽기). 이미 지난 계정은 들지 않는다."""
    today = now.astimezone(SEOUL).date()
    last = today + timedelta(days=EXPIRY_NOTICE_DAYS)
    found = [
        Expiring(
            workspace_id=item.workspace_id,
            expires_on=item.ends_at.astimezone(SEOUL).date() - timedelta(days=1),
            eat_firm_name=item.eat_firm_name,
        )
        for item in passes
        if item.ends_at is not None
    ]
    return tuple(
        sorted(
            (item for item in found if today <= item.expires_on <= last),
            key=lambda item: (item.expires_on, item.workspace_id),
        )
    )


def _customer_link(origin: str | None, workspace_id: int) -> str | None:
    return None if origin is None else f"{origin.rstrip('/')}/admin/customers/{workspace_id}"


def _customer_line(customer: NewCustomer) -> str:
    parts = [f"고객 {customer.workspace_id}"]
    if customer.eat_firm_name:
        parts.append(customer.eat_firm_name)
    parts.append(f"{customer.business_number_prefix}-**")
    if customer.same_number_workspace_ids:
        parts.append(
            "같은 번호: "
            + ", ".join(f"고객 {other}" for other in customer.same_number_workspace_ids)
        )
    return " · ".join(parts)


def format_new_customer(customer: NewCustomer, *, origin: str | None) -> str:
    """`새 고객 · 고객 12 · 청솔푸드 · 194-** · 같은 번호: 고객 1` 뒤에 고객 화면 링크(`docs/product/admin-area.md` §9.2)."""
    text = f"새 고객 · {_customer_line(customer)}"
    link = _customer_link(origin, customer.workspace_id)
    return text if link is None else f"{text}\n{link}"


def format_morning(
    expiring: Sequence[Expiring],
    unhandled: Sequence[NewCustomer],
    *,
    origin: str | None,
) -> str | None:
    """아침 한 통. 만료 7일 안 계정과 한 시간 넘게 처리하지 않은 새 고객을 묶는다. 둘 다 없으면 보내지 않는다 — 매일 "0곳"이 오면 알림이
    배경이 된다."""
    if not expiring and not unhandled:
        return None
    blocks: list[str] = []
    if expiring:
        names = " · ".join(
            f"{item.eat_firm_name or f'고객 {item.workspace_id}'} {item.expires_on:%m-%d}"
            for item in expiring
        )
        block = f"만료 7일 전 {len(expiring)}곳 · {names}"
        if origin is not None:
            block += f"\n{origin.rstrip('/')}/admin/customers"
        blocks.append(block)
    if unhandled:
        lines = [f"처리 안 한 새 고객 {len(unhandled)}곳"]
        for customer in unhandled:
            link = _customer_link(origin, customer.workspace_id)
            lines.append(
                _customer_line(customer) if link is None else f"{_customer_line(customer)}\n{link}"
            )
        blocks.append("\n".join(lines))
    return "\n\n".join(blocks)


class OperatorLedger(Protocol):
    def unsent_new_customers(self, *, since: datetime) -> tuple[NewCustomer, ...]: ...
    def unhandled_new_customers(
        self, *, registered_before: datetime
    ) -> tuple[NewCustomer, ...]: ...
    def latest_pass_ends(self) -> tuple[PassEnd, ...]: ...
    def morning_sent_since(self, since: datetime) -> bool: ...
    def record(
        self,
        *,
        kind: str,
        operator_event_id: int | None,
        sent_at: datetime,
        ok: bool,
        error: str | None,
    ) -> None: ...


class OperatorAlertLedger:
    """운영 알림이 `monitoring.notification`에 남기는 행과 그 행으로 하는 중복 판정."""

    def __init__(self, *, query: Query, mutate: Mutate, environment: str) -> None:
        self._query = query
        self._mutate = mutate
        self._environment = environment

    def unsent_new_customers(self, *, since: datetime) -> tuple[NewCustomer, ...]:
        rows = self._query(
            _NEW_CUSTOMERS, {"since": since, "environment": self._environment}
        )
        return tuple(_new_customer(row) for row in rows)

    def unhandled_new_customers(
        self, *, registered_before: datetime
    ) -> tuple[NewCustomer, ...]:
        rows = self._query(_UNHANDLED, {"registered_before": registered_before})
        return tuple(_new_customer(row) for row in rows)

    def latest_pass_ends(self) -> tuple[PassEnd, ...]:
        return tuple(
            PassEnd(
                workspace_id=int(row["workspace_id"]),
                ends_at=row["account_pass_ends_at"],
                eat_firm_name=row["eat_firm_name"],
            )
            for row in self._query(_LATEST_PASS_ENDS, {})
        )

    def morning_sent_since(self, since: datetime) -> bool:
        rows = self._query(
            _MORNING_SENT_SINCE, {"environment": self._environment, "since": since}
        )
        return bool(rows) and int(rows[0]["sent"]) > 0

    def record(
        self,
        *,
        kind: str,
        operator_event_id: int | None,
        sent_at: datetime,
        ok: bool,
        error: str | None,
    ) -> None:
        self._mutate(
            _RECORD,
            {
                "environment": self._environment,
                "kind": kind,
                "sent_at": sent_at,
                "ok": ok,
                "error": error,
                "operator_event_id": operator_event_id,
            },
        )


def _send(
    notify: Notifier,
    ledger: OperatorLedger,
    *,
    text: str,
    kind: str,
    operator_event_id: int | None,
    at: datetime,
) -> None:
    """한 통을 보내고 결과를 행으로 남긴다. 실패도 행이 되고 예외를 그대로 올린다 — 위반 알림과 같은 규칙이다(runner._send). 회차가 끝까지
    끝나지 않아야 바깥 심장박동이 끊김을 알리고, 보내지 못한 새 고객은 다음 회차가 다시 고른다."""
    try:
        notify(text)
    except Exception as error:
        ledger.record(
            kind=kind,
            operator_event_id=operator_event_id,
            sent_at=at,
            ok=False,
            error=f"{type(error).__name__}: {error}",
        )
        raise
    ledger.record(
        kind=kind, operator_event_id=operator_event_id, sent_at=at, ok=True, error=None
    )


def run_operator_alerts(
    *,
    ledger: OperatorLedger,
    notify: Notifier,
    origin: str | None,
    now: datetime,
) -> OperatorAlertResult:
    """새 고객은 사건마다 한 통씩 곧바로, 아침 자리에서는 만료 7일 안과 처리 안 한 새 고객을 한 통으로 보낸다."""
    sent_customers: list[int] = []
    for customer in ledger.unsent_new_customers(since=now - NEW_CUSTOMER_LOOKBACK):
        _send(
            notify,
            ledger,
            text=format_new_customer(customer, origin=origin),
            kind=NEW_CUSTOMER_KIND,
            operator_event_id=customer.operator_event_id,
            at=now,
        )
        sent_customers.append(customer.workspace_id)

    morning_sent = False
    due = morning_due_at(now)
    if due is not None and not ledger.morning_sent_since(due):
        text = format_morning(
            expiring_soon(ledger.latest_pass_ends(), now=now),
            ledger.unhandled_new_customers(registered_before=now - UNHANDLED_AFTER),
            origin=origin,
        )
        if text is not None:
            _send(
                notify,
                ledger,
                text=text,
                kind=MORNING_KIND,
                operator_event_id=None,
                at=now,
            )
            morning_sent = True

    return OperatorAlertResult(
        new_customers=tuple(sent_customers), morning_sent=morning_sent
    )
