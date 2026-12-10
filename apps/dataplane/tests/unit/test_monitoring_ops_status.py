"""모듈 책임: ops:status 한 장이 감시 원장·상태 보고와 같은 판정을 쓰고, 읽기만 하며, 모르는 값을 정상으로 뭉개지 않음을 고정한다."""

from __future__ import annotations

import json
from collections.abc import Mapping, Sequence
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import Any

import pytest

from eatbid.cli.ops_status import _STATUS_LINE, _service_proxy_path
from eatbid.monitoring.ops_status import (
    collect_ops_status,
    format_ops_status,
    ops_status_json,
)
from eatbid.monitoring.status_collect import StatusSources

_지금 = datetime(2026, 12, 10, 5, 0, tzinfo=UTC)


def _원장_행(key: str, *, days: int, severity: str = "normal") -> dict[str, Any]:
    return {
        "violation_id": 1,
        "violation_key": key,
        "severity": severity,
        "title": "기대 이름",
        "detail": "detail=1",
        "runbook": "docs/x.md",
        "first_seen_at": _지금 - timedelta(days=days),
        "observation": "observed",
        "last_notified_at": None,
    }


def _조회(
    *,
    마지막_회차: datetime | None,
    원장: Sequence[Mapping[str, Any]] = (),
    알림: Sequence[Mapping[str, Any]] = (),
    쓰기_기록: list[str] | None = None,
):
    def run_query(sql: str, parameters: Mapping[str, Any]) -> Sequence[Mapping[str, Any]]:
        text = " ".join(sql.split()).lower()
        if text.startswith(("insert", "update", "delete")) and 쓰기_기록 is not None:
            쓰기_기록.append(text)
        if "from monitoring.violation" in text and "resolved_at is null" in text:
            return list(원장)
        if "from monitoring.round" in text:
            return [{"last_round_at": 마지막_회차}]
        if "from monitoring.notification" in text:
            return list(알림)
        if "core." in text:
            raise PermissionError("permission denied for schema core")
        if "group by mode" in text:
            return [
                {
                    "mode": "poll-open",
                    "ticks": 37,
                    "failed": 0,
                    "last_success_at": _지금 - timedelta(minutes=3),
                    "last_productive_at": _지금 - timedelta(minutes=3),
                    "published": Decimal(704),
                }
            ]
        if "backfill_coverage" in text:
            return [{"complete": 135, "total": 135, "unresolved": 11, "unresolved_windows": 10}]
        return []

    return run_query


def _한_장(run_query) -> Any:
    return collect_ops_status(
        environment="prod",
        now=_지금,
        run_query=run_query,
        sources=StatusSources(),
        list_resources=None,
    )


def test_원장의_열린_위반에_선언의_사람_말을_붙여_상태_보고_꼴로_낸다() -> None:
    상태 = _한_장(
        _조회(
            마지막_회차=_지금 - timedelta(minutes=5),
            원장=[_원장_행("item-vocabulary-gap:org_round_summary:과자류", days=3)],
        )
    )

    글 = format_ops_status(상태)

    assert "✅ 감시 회차: 마지막 12-10 13:55 (5분 전)" in 글
    assert "[prod] 지금 상태 보고 · 12-10 00:00 ~ 12-10 14:00" in 글
    assert "품목 이름에 우리가 모르는 낱말이 나타났습니다" in 글
    assert "· poll-open: 37회 · 실패 0" in 글


def test_감시_회차가_30분_넘게_비면_원장을_지금의_사실로_읽지_않게_알린다() -> None:
    상태 = _한_장(_조회(마지막_회차=_지금 - timedelta(minutes=45)))

    assert format_ops_status(상태).startswith("❌ 감시 회차: 마지막")


def test_core를_못_읽는_읽기_계정이어도_멈춘_발행_수는_원장의_같은_기대로_센다() -> None:
    """읽기 전용 계정은 core 권한이 없다. 발행 구획 전체를 '확인 못 함'으로 두면 매번 살펴볼 곳으로 잡힌다."""
    상태 = _한_장(
        _조회(
            마지막_회차=_지금,
            원장=[_원장_행("stale-validated-publication:ac5f7271", days=1)],
        )
    )

    글 = format_ops_status(상태)

    assert "· 검사 통과 뒤 멈춘 발행: 1건" in 글
    assert "· 과거 공고 달 창 완결: 135/135" in 글


def test_알림_발송_실패는_숫자와_마지막_오류로_남긴다() -> None:
    상태 = _한_장(
        _조회(
            마지막_회차=_지금,
            알림=[
                {"kind": "opened", "sent": 3, "failed": 1, "last_sent_at": _지금, "last_error": "HTTPStatusError: 429"}
            ],
        )
    )

    글 = format_ops_status(상태)

    assert "⚠️ 알림 발송(24시간): opened 3 · 실패 1" in 글
    assert "마지막 실패: HTTPStatusError: 429" in 글


def test_JSON은_같은_사실을_담고_모르는_값은_이유로_남기며_건수는_정수다() -> None:
    상태 = _한_장(_조회(마지막_회차=_지금))

    문서 = json.loads(json.dumps(ops_status_json(상태), ensure_ascii=False))

    assert 문서["modes_7d"][0]["published"] == 704
    assert 문서["report"]["backend"] == {"unavailable": "클러스터 조회 수단 없음"}
    assert 문서["monitor"]["stale_after_seconds"] == 1800.0


def test_한_장을_모으는_동안_어떤_쓰기_문장도_보내지_않는다() -> None:
    쓰기: list[str] = []

    _한_장(
        _조회(
            마지막_회차=_지금,
            원장=[_원장_행("planned-release-age", days=55)],
            쓰기_기록=쓰기,
        )
    )

    assert 쓰기 == []


def test_서비스_주소를_API_서버_proxy_경로로_옮긴다() -> None:
    assert (
        _service_proxy_path("http://server.eatbid.svc/health/ready")
        == "/api/v1/namespaces/eatbid/services/server:80/proxy/health/ready"
    )
    assert (
        _service_proxy_path("http://victoria-metrics.observability.svc:8428/api/v1/query")
        == "/api/v1/namespaces/observability/services/victoria-metrics:8428/proxy/api/v1/query"
    )


@pytest.mark.parametrize(
    ("줄", "코드"),
    [
        ('round_trippers.go:632] "Response" verb="GET" url="https://h:6443/x" status="200 OK" milliseconds=122', "200"),
        ("round_trippers.go:553] GET https://h:6443/x 503 Service Unavailable in 4 milliseconds", "503"),
    ],
)
def test_kubectl_자세한_줄에서_응답_코드를_읽는다(줄: str, 코드: str) -> None:
    found = _STATUS_LINE.findall(줄)

    assert next(code for code in found[-1] if code) == 코드
