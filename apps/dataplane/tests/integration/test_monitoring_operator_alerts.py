"""모듈 책임: 운영 알림 질의가 실제 스키마(app.operator_event·monitoring.notification)에서 돌고 같은 사건을 두 번 보내지 않는지 고정한다."""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from datetime import UTC, datetime, timedelta
from typing import Any

from psycopg.rows import dict_row

from eatbid.monitoring.operator_alerts import OperatorAlertLedger, run_operator_alerts

from .conftest import MigratedDatabase

# 2026-12-09 08:18 KST, 아침 자리 안이다.
지금 = datetime(2026, 12, 8, 23, 18, tzinfo=UTC)
ENVIRONMENT = "ops-alert-test"


def test_실제_스키마에서_새_고객은_한_번만_가고_아침_한_통은_만료와_처리_안_한_고객을_묶는다(
    migrated_db: MigratedDatabase,
) -> None:
    """SQL 문자열이 실제 표·열 이름과 bigint[]·timestamptz 왕복을 맞게 다루는지는 여기서만 드러난다."""
    with migrated_db.connect() as connection:

        def query(sql: str, parameters: Mapping[str, Any]) -> Sequence[Mapping[str, Any]]:
            with connection.transaction(), connection.cursor(row_factory=dict_row) as cursor:
                cursor.execute(sql, parameters)
                return list(cursor.fetchall())

        def mutate(sql: str, parameters: Mapping[str, Any]) -> list[dict[str, Any]]:
            with connection.cursor(row_factory=dict_row) as cursor:
                cursor.execute(sql, parameters)
                rows = list(cursor.fetchall()) if cursor.description else []
            connection.commit()
            return rows

        with connection.cursor(row_factory=dict_row) as cursor:
            cursor.execute(
                "insert into app.workspace (name) values ('a'), ('b'), ('c') returning workspace_id"
            )
            first, second, expiring = (int(row["workspace_id"]) for row in cursor.fetchall())
            cursor.execute(
                """
                insert into app.operator_event
                  (workspace_id, kind, occurred_at, business_number_prefix, eat_firm_name, same_number_workspace_ids)
                values
                  (%(first)s, 'customer_registered', %(old)s, '900', '해들푸드', '{}'),
                  (%(second)s, 'customer_registered', %(old)s, '900', null, %(same)s::bigint[])
                """,
                {"first": first, "second": second, "old": 지금 - timedelta(hours=3), "same": [first]},
            )
            # 첫 고객은 이용권을 받아 처리됐다. 셋째 계정은 2026-12-13 00:00 KST에 끝나 만료일이 12-12다.
            cursor.execute(
                """
                insert into app.operator_event (workspace_id, kind, occurred_at, eat_firm_name, account_pass_ends_at)
                values (%(first)s, 'account_pass_changed', %(at)s, '해들푸드', %(far)s),
                       (%(expiring)s, 'account_pass_changed', %(at)s, '부산 사하식품', %(soon)s)
                """,
                {
                    "first": first,
                    "expiring": expiring,
                    "at": 지금 - timedelta(hours=2),
                    "far": datetime(2027, 6, 1, 15, tzinfo=UTC),
                    "soon": datetime(2026, 12, 12, 15, tzinfo=UTC),
                },
            )
        connection.commit()

        ledger = OperatorAlertLedger(query=query, mutate=mutate, environment=ENVIRONMENT)
        sent: list[str] = []
        result = run_operator_alerts(ledger=ledger, notify=sent.append, origin="https://eatbid.net", now=지금)
        again = run_operator_alerts(
            ledger=ledger, notify=sent.append, origin="https://eatbid.net", now=지금 + timedelta(minutes=15)
        )

        with connection.cursor(row_factory=dict_row) as cursor:
            cursor.execute(
                "select kind, operator_event_id is not null as has_event, ok from monitoring.notification"
                " where environment = %(environment)s order by notification_id",
                {"environment": ENVIRONMENT},
            )
            recorded = cursor.fetchall()

    assert sorted(result.new_customers) == [first, second]
    assert result.morning_sent is True
    assert again.new_customers == ()
    assert again.morning_sent is False
    assert [row["kind"] for row in recorded] == ["new_customer", "new_customer", "operator_morning"]
    assert [row["has_event"] for row in recorded] == [True, True, False]

    assert sorted(sent[:2]) == sorted(
        f"새 고객이 가입했어요\nhttps://eatbid.net/admin/customers/{workspace_id}"
        for workspace_id in (first, second)
    )
    # 이용권을 받은 첫 고객은 처리됐고, 둘째 고객만 아침 묶음에 다시 센다.
    assert sent[2] == (
        "만료 7일 전 1곳 · 부산 사하식품 12-12\n"
        "https://eatbid.net/admin/customers\n"
        "\n"
        "처리 안 한 새 고객 1곳\n"
        "https://eatbid.net/admin/customers?state=new"
    )
    # 사건 줄에 있는 번호 앞자리와 상호도 새 고객 글에는 나가지 않는다.
    assert all("900" not in text and "해들푸드" not in text for text in sent)
