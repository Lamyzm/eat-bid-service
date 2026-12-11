from __future__ import annotations

from datetime import UTC, datetime, timedelta
from uuid import UUID
from zoneinfo import ZoneInfo

from psycopg.rows import dict_row

from eatbid.ingest.postgres_first_seen import PsycopgFirstSeenRecorder
from eatbid.ingest.postgres_release_repository import PsycopgSourceReleaseRepository
from eatbid.monitoring.expectations import AUCTION_E2E_SLO, EXPECTATIONS
from eatbid.pipeline.discover import DiscoveryPlan, discover_release
from eatbid.pipeline.discovery_persistence import RawFirstDiscoveryPersistence
from eatbid.pipeline.refetch_baseline import PsycopgRefetchBaselineReader
from eatbid.source.client import SourceResponse

from ..unit.fakes import StaticSourceClient
from .conftest import PipelineServices

SEOUL = ZoneInfo("Asia/Seoul")
# 지연 view는 첫 감지 7일 창만 읽으므로 시험 시각도 지금 가까이 둔다.
T0 = datetime.now(UTC).replace(microsecond=0) - timedelta(hours=2)


def _날짜(at: datetime, *, days: int = 0) -> str:
    return (at.astimezone(SEOUL).date() + timedelta(days=days)).strftime("%Y%m%d")


def _목록(total: int, rows: tuple[tuple[str, str], ...]) -> bytes:
    body = "".join(
        f'<Row><Col id="TOT_CNT">{total}</Col><Col id="ETN_BID_ID">{bid_id}</Col>'
        '<Col id="BID_CNT">0</Col><Col id="ETN_BID_STT_NM">입찰공고</Col>'
        '<Col id="BID_END_DT">20991231100000000</Col>'
        '<Col id="LAST_CHG_DT">20260902175956000</Col>'
        f'<Col id="BID_STRT_DT">{opened}</Col></Row>'
        for bid_id, opened in rows
    )
    return (
        '<Root xmlns="http://www.nexacroplatform.com/platform/dataset">'
        f'<Dataset id="ds_list"><Rows>{body}</Rows></Dataset></Root>'
    ).encode()


def _발견(
    services: PipelineServices,
    *,
    round_number: int,
    as_of: datetime,
    end_date: str,
    body: bytes,
    mode: str = "daily-reconcile",
) -> UUID:
    prefix = f"63{round_number:02d}0000-0000-0000-0000-00000000000"
    run_id = UUID(f"{prefix}1")
    persistence = RawFirstDiscoveryPersistence(
        ingest_repository=services.repository,
        release_repository=PsycopgSourceReleaseRepository(services.connection),
        raw_store=services.store,
        baseline_reader=PsycopgRefetchBaselineReader(services.connection, services.store),
        first_seen=PsycopgFirstSeenRecorder(services.connection),
    )
    discover_release(
        DiscoveryPlan(
            source_release_id=UUID(f"{prefix}2"),
            run_id=run_id,
            detail_run_id=UUID(f"{prefix}3"),
            mode=mode,  # type: ignore[arg-type]
            release_name=f"#634 회차 {round_number}",
            as_of=as_of,
            build_sha="a" * 64,
            parser_version="eat-v1",
            started_at=as_of,
            completed_at=as_of,
            start_date=end_date,
            end_date=end_date,
            progress_status_code="",
            region_code="",
            page_size=100,
            page_budget=1,
        ),
        persistence,
        StaticSourceClient(SourceResponse(200, body, as_of)),
    )
    return run_id


def _기준(services: PipelineServices) -> datetime:
    """이 시험의 첫 회차 시각이다. 공유 시험 DB에는 다른 시험이 남긴 실시간 회차가 있어, 직전 회차 판정이 그것을 집지 않게
    이 시험의 회차를 모두 그보다 뒤에 둔다. 직전 회차는 시험이 직접 만든 회차만 되도록 한다."""
    with services.connection.transaction(), services.connection.cursor() as cursor:
        cursor.execute("select max(started_at) from ingest.run")
        (latest,) = cursor.fetchone() or (None,)
    if latest is None:
        return T0
    return max(T0, latest.replace(microsecond=0) + timedelta(minutes=1))


def _처음_봄(services: PipelineServices) -> dict[str, tuple[object, ...]]:
    with services.connection.transaction(), services.connection.cursor() as cursor:
        cursor.execute(
            "select external_bid_id, first_run_id, prior_run_id, prior_in_window, first_listed_at"
            "  from ingest.attempt_first_seen"
        )
        return {str(row[0]): tuple(row[1:]) for row in cursor.fetchall()}


def test_처음_본_공고만_적고_직전_회차의_창_안이었는지를_입찰_시작일로_가른다(
    pipeline_services: PipelineServices,
) -> None:
    base = _기준(pipeline_services)
    yesterday = _날짜(base, days=-1)
    today = _날짜(base)
    tomorrow = _날짜(base, days=1)
    # 직전 회차를 시험이 정한다. 어제 창만 읽었으므로 오늘 시작하는 공고는 줄 수 없었다.
    zero = _발견(
        pipeline_services,
        round_number=8,
        as_of=base,
        end_date=yesterday,
        body=_목록(1, (("9000", f"{yesterday}090000000"),)),
    )
    first = _발견(
        pipeline_services,
        round_number=1,
        as_of=base + timedelta(minutes=10),
        end_date=today,
        body=_목록(1, (("9001", f"{today}090000000"),)),
    )
    later = base + timedelta(minutes=40)
    second = _발견(
        pipeline_services,
        round_number=2,
        as_of=later,
        end_date=tomorrow,
        body=_목록(
            3,
            (
                ("9001", f"{today}090000000"),
                # 오늘 시작인데 직전 회차가 못 봤다 — 그 사이 게시된 공고다.
                ("9002", f"{today}100000000"),
                # 내일 시작이라 직전 회차(오늘 창)는 원천이 줄 수 없었다.
                ("9003", f"{tomorrow}090000000"),
            ),
        ),
    )

    seen = _처음_봄(pipeline_services)

    # 이미 본 공고는 다음 회차가 덮지 않는다 — 첫 관측은 바뀌지 않는다.
    assert seen["9001"][:3] == (first, zero, False)
    assert seen["9002"][:3] == (second, first, True)
    assert seen["9003"][:3] == (second, first, False)
    assert seen["9002"][3] == later


def test_지연_view는_시작점_근거를_가르고_창_밖_공고는_시작점을_비운다(
    pipeline_services: PipelineServices,
) -> None:
    base = _기준(pipeline_services)
    today = _날짜(base)
    tomorrow = _날짜(base, days=1)
    # 9101은 입찰 시작이 비어 직전 회차 창 안이었는지 판정할 수 없다 — `unknown`이다.
    _발견(pipeline_services, round_number=3, as_of=base, end_date=today, body=_목록(1, (("9101", ""),)))
    _발견(
        pipeline_services,
        round_number=4,
        as_of=base + timedelta(minutes=10),
        end_date=tomorrow,
        body=_목록(
            3,
            (
                ("9101", ""),
                ("9102", f"{today}100000000"),
                ("9103", f"{tomorrow}090000000"),
            ),
        ),
    )

    with pipeline_services.connection.transaction(), pipeline_services.connection.cursor() as cursor:
        cursor.execute(
            "select external_bid_id, start_basis, start_at, prior_run_started_at"
            "  from monitoring.auction_latency order by external_bid_id"
        )
        rows = {str(row[0]): row[1:] for row in cursor.fetchall()}

    assert rows["9101"][:2] == ("unknown", None)
    assert rows["9103"][:2] == ("outside-window", None)
    basis, start_at, prior_started = rows["9102"]
    assert basis == "prior-run"
    # 시작점은 직전 회차 시작과 입찰 시작일 00:00 KST 가운데 늦은 쪽이다.
    open_day = datetime.strptime(today, "%Y%m%d").replace(tzinfo=SEOUL)
    assert start_at == max(prior_started, open_day)


def test_백필_회차는_처음_본_시각을_적지_않는다(pipeline_services: PipelineServices) -> None:
    today = _날짜(T0)
    _발견(
        pipeline_services,
        round_number=5,
        as_of=T0,
        end_date=today,
        body=_목록(1, (("9201", f"{today}090000000"),)),
        mode="backfill",
    )

    assert "9201" not in _처음_봄(pipeline_services)


def test_e2e_SLO_기대는_아직_안_보인_공고를_지금까지의_지연으로_세어_보고한다(
    pipeline_services: PipelineServices,
) -> None:
    """끝을 모르는 공고를 표본에서 빼면 가장 늦은 공고가 사라진다. 그래서 아직 스냅숏에 없는 공고는 기준 시각까지를
    지연으로 센다(ADR 0115 결정 1)."""
    base = _기준(pipeline_services)
    today = _날짜(base)
    _발견(pipeline_services, round_number=6, as_of=base, end_date=today, body=_목록(1, (("9301", f"{today}090000000"),)))
    _발견(
        pipeline_services,
        round_number=7,
        as_of=base + timedelta(minutes=2),
        end_date=today,
        body=_목록(2, (("9301", f"{today}090000000"), ("9302", f"{today}100000000"))),
    )
    (slo,) = [item for item in EXPECTATIONS if item.key == AUCTION_E2E_SLO]

    def _질의(at: datetime) -> list[dict[str, object]]:
        with pipeline_services.connection.transaction(), pipeline_services.connection.cursor(
            row_factory=dict_row
        ) as cursor:
            cursor.execute(slo.sql, {**slo.parameters, "at": at})
            return list(cursor.fetchall())

    (row,) = _질의(base + timedelta(minutes=30))
    assert int(row["samples"]) >= 1
    assert float(row["visible_p95_minutes"]) > 10
