from __future__ import annotations

import json
from datetime import UTC, datetime, timedelta
from pathlib import Path
from types import SimpleNamespace
from uuid import UUID

import pytest

from eatbid.composition import Application
from eatbid.ingest.postgres_first_seen import PsycopgFirstSeenRecorder
from eatbid.ingest.postgres_release_repository import PsycopgSourceReleaseRepository
from eatbid.ingest.release_repository import ReleaseObservationMembershipError
from eatbid.mart.eligibility_round import fill_eligibility_round
from eatbid.mart.models import DEFAULT_REGION_SCHEME
from eatbid.mart.open_auction_snapshot import open_auction_snapshot_filler
from eatbid.mart.org_round_summary import fill_org_round_summary
from eatbid.mart.postgres_repository import PsycopgMartBuildRepository
from eatbid.mart.win_rate_distribution import fill_win_rate_distribution
from eatbid.pipeline.discover import DiscoveryPlan, DiscoveryResult, discover_release
from eatbid.pipeline.discovery_persistence import RawFirstDiscoveryPersistence
from eatbid.pipeline.refetch_baseline import PsycopgRefetchBaselineReader
from eatbid.source.client import SourceResponse

from ..unit.fakes import StaticSourceClient
from .conftest import MigratedDatabase, PipelineServices
from .mart_support import MART_AS_OF

LIST_FIXTURE = Path(__file__).parents[1] / "fixtures" / "eat" / "bid-list-one.xml"
DETAIL_FIXTURE = Path(__file__).parents[1] / "fixtures" / "eat" / "bid-detail-one.xml"
BUILD_SHA = "a" * 64
T0 = datetime(2026, 9, 7, 0, 0, tzinfo=UTC)
POLL = timedelta(minutes=30)


def _정체성(round_number: int) -> dict[str, UUID]:
    prefix = f"76{round_number:02d}0000-0000-0000-0000-00000000000"
    return {
        "run_id": UUID(f"{prefix}1"),
        "source_release_id": UUID(f"{prefix}2"),
        "detail_run_id": UUID(f"{prefix}3"),
        "publication_id": UUID(f"{prefix}4"),
    }


def _발견(
    services: PipelineServices,
    *,
    round_number: int,
    mode: str,
    list_body: bytes,
    as_of: datetime,
) -> DiscoveryResult:
    identity = _정체성(round_number)
    persistence = RawFirstDiscoveryPersistence(
        ingest_repository=services.repository,
        release_repository=PsycopgSourceReleaseRepository(services.connection),
        raw_store=services.store,
        baseline_reader=PsycopgRefetchBaselineReader(services.connection, services.store),
        first_seen=PsycopgFirstSeenRecorder(services.connection),
    )
    return discover_release(
        DiscoveryPlan(
            source_release_id=identity["source_release_id"],
            run_id=identity["run_id"],
            detail_run_id=identity["detail_run_id"],
            mode=mode,  # type: ignore[arg-type]
            release_name=f"EAT-76 회차 {round_number}",
            as_of=as_of,
            build_sha=BUILD_SHA,
            parser_version="eat-v1",
            started_at=as_of,
            completed_at=as_of,
            start_date="20260907",
            end_date="20260907",
            progress_status_code="",
            region_code="",
            page_size=100,
            page_budget=1,
        ),
        persistence,
        StaticSourceClient(SourceResponse(200, list_body, as_of)),
    )


def _애플리케이션(
    services: PipelineServices, *, fetched_at: datetime, mart_repository: object = None
) -> Application:
    return Application(
        connection=services.connection,
        http_client=StaticSourceClient(
            SourceResponse(200, DETAIL_FIXTURE.read_bytes(), fetched_at)
        ),
        raw_store=services.store,
        ingest_repository=services.repository,
        release_repository=PsycopgSourceReleaseRepository(services.connection),
        normalization_repository=services.normalization_repository,
        publication_repository=services.publication_repository,
        replay_repository=services.replay_repository,
        projection_repository=services.projection_repository,
        mart_repository=mart_repository,
    )


def _build_marts_인자(round_number: int, *, built_at: datetime) -> SimpleNamespace:
    identity = _정체성(round_number)
    return SimpleNamespace(
        source_release_id=identity["source_release_id"],
        run_id=identity["detail_run_id"],
        publication_id=identity["publication_id"],
        mart=None,
        calc_version="mart-eat-98",
        build_sha=BUILD_SHA,
        parser_version="eat-v1",
        region_scheme=DEFAULT_REGION_SCHEME,
        as_of=built_at,
        built_at=built_at,
    )


def _스냅샷_build_수(services: PipelineServices, publication_id: UUID) -> int:
    with services.connection.cursor() as cursor:
        cursor.execute(
            "select count(*) from mart.build "
            "where mart_name = 'open_auction_snapshot' and publication_id = %s",
            (publication_id,),
        )
        row = cursor.fetchone()
    services.connection.commit()
    assert row is not None
    return int(row[0])


def _mart_repository(
    services: PipelineServices, migrated_db: MigratedDatabase
) -> PsycopgMartBuildRepository:
    return PsycopgMartBuildRepository(
        services.connection,
        migrated_db.connect,
        {
            "org_round_summary": fill_org_round_summary,
            "win_rate_distribution_monthly": fill_win_rate_distribution,
            "open_auction_snapshot": open_auction_snapshot_filler(services.store),
            "eligibility_round": fill_eligibility_round,
        },
    )


def _상세까지_발행한다(
    services: PipelineServices, result: DiscoveryResult, *, round_number: int, at: datetime
) -> None:
    identity = _정체성(round_number)
    application = _애플리케이션(services, fetched_at=at)
    for external_bid_id in result.detail_external_bid_ids:
        observation = application.capture(
            SimpleNamespace(
                source_release_id=identity["source_release_id"],
                run_id=identity["detail_run_id"],
                external_bid_id=external_bid_id,
            )
        )
        application.normalize(
            SimpleNamespace(
                source_release_id=identity["source_release_id"],
                run_id=identity["detail_run_id"],
                observation_id=observation.observation_id,
                parser_version="eat-v1",
                normalized_at=at,
            )
        )
    publication = application.validate(
        SimpleNamespace(
            source_release_id=identity["source_release_id"],
            run_id=identity["detail_run_id"],
            publication_id=identity["publication_id"],
            validated_at=at,
        )
    )
    assert publication.status == "validated"
    application.project(
        SimpleNamespace(
            source_release_id=identity["source_release_id"],
            run_id=identity["detail_run_id"],
            publication_id=identity["publication_id"],
            build_sha=BUILD_SHA,
            activated_at=at,
        )
    )


def _release_상태(services: PipelineServices, source_release_id: UUID) -> tuple[object, ...]:
    with services.connection.cursor() as cursor:
        cursor.execute(
            """
            select release.status, dataset.expected_count, dataset.observed_count
              from ingest.source_release as release
              join ingest.source_release_dataset as dataset
                on dataset.source_release_id = release.source_release_id
             where release.source_release_id = %s and dataset.endpoint = 'bid-detail'
            """,
            (source_release_id,),
        )
        row = cursor.fetchone()
    services.connection.commit()
    assert row is not None
    return row


def test_poll_open은_봉인된_직전_release를_기준으로_바뀐_공고만_다시_부르고_빈_회차도_발행한다(
    pipeline_services: PipelineServices,
) -> None:
    unchanged = LIST_FIXTURE.read_bytes()
    bid_arrived = unchanged.replace(
        b'<Col id="BID_CNT">0</Col>', b'<Col id="BID_CNT">1</Col>', 1
    )
    corrected = bid_arrived.replace(
        b'<Col id="LAST_CHG_DT">20260902175956000</Col>',
        b'<Col id="LAST_CHG_DT">20260907100000000</Col>',
        1,
    )
    assert len({unchanged, bid_arrived, corrected}) == 3

    # 회차 1: 기준이 될 daily-reconcile. 목록 전부의 상세를 부르고 봉인까지 간다.
    first = _발견(
        pipeline_services, round_number=1, mode="daily-reconcile", list_body=unchanged, as_of=T0
    )
    assert first.refetch_reason_counts == {"full-mode": 1, "unchanged": 0}
    _상세까지_발행한다(pipeline_services, first, round_number=1, at=T0)
    assert _release_상태(pipeline_services, first.source_release_id) == ("sealed", 1, 1)

    # 회차 2: 신호가 그대로인 poll-open. 상세 request unit이 0건이어도 봉인·검증·발행이 닫힌다.
    second = _발견(
        pipeline_services, round_number=2, mode="poll-open", list_body=unchanged, as_of=T0 + POLL
    )
    assert second.baseline_source_release_id == first.source_release_id
    assert second.detail_external_bid_ids == ()
    assert second.external_bid_id_chunks == ()
    assert second.refetch_reason_counts == {"unchanged": 1}
    _상세까지_발행한다(pipeline_services, second, round_number=2, at=T0 + POLL)
    assert _release_상태(pipeline_services, second.source_release_id) == ("sealed", 0, 0)

    # 회차 3: 마감 전에 BID_CNT만 오른 poll-open. 상세를 부르지 않고 빈 회차로 닫힌다(ADR 0136).
    third = _발견(
        pipeline_services,
        round_number=3,
        mode="poll-open",
        list_body=bid_arrived,
        as_of=T0 + 2 * POLL,
    )
    assert third.baseline_source_release_id == second.source_release_id
    assert third.detail_external_bid_ids == ()
    assert third.refetch_reason_counts == {"unchanged": 1}
    _상세까지_발행한다(pipeline_services, third, round_number=3, at=T0 + 2 * POLL)
    assert _release_상태(pipeline_services, third.source_release_id) == ("sealed", 0, 0)

    # 네 번째 회차(번호 7, 4~6은 다른 시험이 쓴다): 공고가 정정된 poll-open. 기준은 가장 최근에 봉인된 회차 3이다.
    fourth = _발견(
        pipeline_services,
        round_number=7,
        mode="poll-open",
        list_body=corrected,
        as_of=T0 + 3 * POLL,
    )
    assert fourth.baseline_source_release_id == third.source_release_id
    assert fourth.detail_external_bid_ids == ("5610615",)
    assert fourth.refetch_reason_counts == {"signal-changed": 1, "unchanged": 0}
    with pipeline_services.connection.cursor() as cursor:
        cursor.execute(
            "select expected_count from ingest.run where run_id = %s",
            (_정체성(7)["detail_run_id"],),
        )
        detail_run = cursor.fetchone()
    pipeline_services.connection.commit()
    assert detail_run == (1,)


def test_결과_줄은_상태가_바뀐_공고만_부르고_정시_수집의_기준을_흐리지_않는다(
    pipeline_services: PipelineServices,
) -> None:
    """ADR 0064. 결과 줄은 목록을 다 읽지만 상세는 상태 라벨이 바뀐 공고만 부른다. 그 release가 정시 수집의 기준이
    되면 새 공고와 마감 연장·정정을 다음 정시 수집이 unchanged로 보고 놓친다. 결과 줄 자신은 자기 release를 기준으로 삼아
    이미 받은 낙찰 공고를 다시 부르지 않는다."""
    listed = LIST_FIXTURE.read_bytes()
    awarded = listed.replace(
        '<Col id="ETN_BID_STT_NM">입찰공고</Col>'.encode(), '<Col id="ETN_BID_STT_NM">낙찰</Col>'.encode(), 1
    )
    awarded_with_bid = awarded.replace(
        b'<Col id="BID_CNT">0</Col>', b'<Col id="BID_CNT">1</Col>', 1
    )
    assert awarded != listed and awarded_with_bid != awarded
    # 같은 DB를 쓰는 다른 시험의 release보다 늦은 관측 시각이어야 "가장 최근 봉인 기준"이 이 시험의 회차가 된다.
    t1 = T0 + timedelta(days=365)

    # 회차 1: 정시 수집 기준. 목록 전부의 상세를 부르고 봉인한다.
    base = _발견(pipeline_services, round_number=11, mode="daily-reconcile", list_body=listed, as_of=t1)
    _상세까지_발행한다(pipeline_services, base, round_number=11, at=t1)

    # 회차 2: 결과 줄. 상태 라벨이 낙찰로 바뀐 공고 하나만 부른다.
    first_results = _발견(
        pipeline_services, round_number=12, mode="poll-results", list_body=awarded, as_of=t1 + POLL
    )
    assert first_results.baseline_source_release_id == base.source_release_id
    assert first_results.detail_external_bid_ids == ("5610615",)
    assert first_results.refetch_reason_counts == {"status-changed": 1, "unchanged": 0}
    _상세까지_발행한다(pipeline_services, first_results, round_number=12, at=t1 + POLL)

    # 회차 3: 다음 결과 줄은 자기 release를 기준으로 삼아 이미 받은 낙찰 공고를 다시 부르지 않는다. 투찰 수 변화는
    # 결과 줄이 볼 신호가 아니다.
    second_results = _발견(
        pipeline_services, round_number=13, mode="poll-results", list_body=awarded_with_bid, as_of=t1 + 2 * POLL
    )
    assert second_results.baseline_source_release_id == first_results.source_release_id
    assert second_results.detail_external_bid_ids == ()
    _상세까지_발행한다(pipeline_services, second_results, round_number=13, at=t1 + 2 * POLL)

    # 회차 4: 정시 수집은 결과 줄 release를 기준으로 삼지 않는다. 기준은 회차 1이라 상태·투찰 수 변화를 모두 본다.
    poll = _발견(
        pipeline_services, round_number=14, mode="poll-open", list_body=awarded_with_bid, as_of=t1 + 3 * POLL
    )
    assert poll.baseline_source_release_id == base.source_release_id
    assert poll.detail_external_bid_ids == ("5610615",)
    assert poll.refetch_reason_counts == {"signal-changed": 1, "unchanged": 0}


def _목록_원본들(services: PipelineServices, *source_release_ids: UUID) -> list[str]:
    """release마다 남은 목록 원본의 내용 지문이다. release 하나에 목록 한 쪽인 시험에서만 쓴다."""
    with services.connection.cursor() as cursor:
        cursor.execute(
            """
            select observation.content_sha256
              from ingest.source_release_observation as member
              join ingest.raw_observation as observation
                on observation.observation_id = member.observation_id
             where member.source_release_id = any(%s) and observation.endpoint = 'bid-list'
             order by observation.observation_id
            """,
            (list(source_release_ids),),
        )
        rows = cursor.fetchall()
    services.connection.commit()
    return [str(row[0]) for row in rows]


def _참여_수_추이(services: PipelineServices, *publication_ids: UUID) -> list[int]:
    with services.connection.cursor() as cursor:
        cursor.execute(
            """
            select snapshot.bid_count
              from mart.open_auction_snapshot as snapshot
              join mart.build as build on build.build_id = snapshot.build_id
              join core.auction_attempt as attempt
                on attempt.auction_attempt_id = snapshot.auction_attempt_id
             where build.publication_id = any(%s) and attempt.external_bid_id = '5610615'
             order by snapshot.observed_at
            """,
            (list(publication_ids),),
        )
        rows = cursor.fetchall()
    services.connection.commit()
    return [int(row[0]) for row in rows]


def test_poll_open_발행의_build_marts가_열린_공고_스냅샷_활성_build를_만든다(
    pipeline_services: PipelineServices, migrated_db: MigratedDatabase
) -> None:
    unchanged = LIST_FIXTURE.read_bytes()
    changed = unchanged.replace(
        b'<Col id="LAST_CHG_DT">20260902175956000</Col>',
        b'<Col id="LAST_CHG_DT">20260907100000000</Col>',
        1,
    )
    assert changed != unchanged
    baseline_at = T0 + 10 * POLL
    polled_at = baseline_at + POLL

    # 회차 4: poll-open의 기준이 될 daily-reconcile. 회차 5: 신호가 바뀐 poll-open 발행.
    baseline = _발견(
        pipeline_services,
        round_number=4,
        mode="daily-reconcile",
        list_body=unchanged,
        as_of=baseline_at,
    )
    _상세까지_발행한다(pipeline_services, baseline, round_number=4, at=baseline_at)
    polled = _발견(
        pipeline_services, round_number=5, mode="poll-open", list_body=changed, as_of=polled_at
    )
    assert polled.detail_external_bid_ids == ("5610615",)
    _상세까지_발행한다(pipeline_services, polled, round_number=5, at=polled_at)
    identity = _정체성(5)
    # 활성 전환은 공유 DB의 현재 활성 build를 물리므로 빌드 시각이 그 build의 활성 시각보다 뒤여야
    # `mart_build_supersession_chronology`를 지난다. 다른 mart test의 고정 시계(MART_AS_OF)보다 뒤에 둔다.
    assert polled_at > MART_AS_OF
    built_at = polled_at

    results = _애플리케이션(
        pipeline_services,
        fetched_at=polled_at,
        mart_repository=_mart_repository(pipeline_services, migrated_db),
    ).build_marts(_build_marts_인자(5, built_at=built_at))

    # --mart 없이 run mode로 골랐다. poll-open 발행 뒤에는 스냅샷만 만들고 과거 기록 mart는 예약에
    # 맡긴다(ADR 0060).
    assert {result.mart_name for result in results} == {"open_auction_snapshot"}
    snapshot = next(r for r in results if r.mart_name == "open_auction_snapshot")
    assert snapshot.status == "active"
    with pipeline_services.connection.cursor() as cursor:
        cursor.execute(
            """
            select count(*)
              from mart.open_auction_snapshot as snapshot
              join mart.build as build on build.build_id = snapshot.build_id
             where build.mart_name = 'open_auction_snapshot' and build.status = 'active'
               and build.publication_id = %s
            """,
            (identity["publication_id"],),
        )
        active_rows = cursor.fetchone()
    pipeline_services.connection.commit()
    assert active_rows is not None and active_rows[0] == snapshot.row_count > 0


def test_마감_전에_투찰만_들어온_회차는_상세_없이도_참여_수를_목록에서_회차마다_남긴다(
    pipeline_services: PipelineServices, migrated_db: MigratedDatabase
) -> None:
    """참여 추이와 값 연구가 회차마다의 참여 수를 읽는다(ADR 0136). 상세를 부르지 않아도 목록 원본과 스냅숏에 남아야 한다.

    DB를 세션이 함께 쓰므로 활성 스냅숏의 시각이 앞뒤 시험(T0+11회차, T0+20회차) 사이에 오게 이 자리에 둔다.
    """
    listed = LIST_FIXTURE.read_bytes()
    baseline_at = T0 + 12 * POLL
    baseline = _발견(
        pipeline_services, round_number=21, mode="daily-reconcile", list_body=listed, as_of=baseline_at
    )
    _상세까지_발행한다(pipeline_services, baseline, round_number=21, at=baseline_at)
    releases: list[UUID] = []
    for step, bid_count in enumerate((4, 9), start=1):
        at = baseline_at + step * POLL
        polled = _발견(
            pipeline_services,
            round_number=21 + step,
            mode="poll-open",
            list_body=listed.replace(
                b'<Col id="BID_CNT">0</Col>', f'<Col id="BID_CNT">{bid_count}</Col>'.encode(), 1
            ),
            as_of=at,
        )
        assert polled.detail_external_bid_ids == ()
        _상세까지_발행한다(pipeline_services, polled, round_number=21 + step, at=at)
        _애플리케이션(
            pipeline_services,
            fetched_at=at,
            mart_repository=_mart_repository(pipeline_services, migrated_db),
        ).build_marts(_build_marts_인자(21 + step, built_at=at))
        releases.append(polled.source_release_id)

    assert len(set(_목록_원본들(pipeline_services, *releases))) == 2
    assert _참여_수_추이(
        pipeline_services, _정체성(22)["publication_id"], _정체성(23)["publication_id"]
    ) == [4, 9]


def test_backfill_발행의_build_marts는_열린_공고_스냅샷_build를_만들지_않는다(
    pipeline_services: PipelineServices, migrated_db: MigratedDatabase
) -> None:
    backfilled_at = T0 + 20 * POLL
    # 회차 6: 과거 창을 읽는 backfill. 같은 목록 fixture라도 스냅샷은 열린 공고의 관측이 아니다.
    backfill = _발견(
        pipeline_services,
        round_number=6,
        mode="backfill",
        list_body=LIST_FIXTURE.read_bytes(),
        as_of=backfilled_at,
    )
    assert backfill.detail_external_bid_ids == ("5610615",)
    _상세까지_발행한다(pipeline_services, backfill, round_number=6, at=backfilled_at)
    identity = _정체성(6)

    results = _애플리케이션(
        pipeline_services,
        fetched_at=backfilled_at,
        mart_repository=_mart_repository(pipeline_services, migrated_db),
    ).build_marts(_build_marts_인자(6, built_at=backfilled_at))

    # 사람이 과거 창 발행으로 부르면 과거 기록 mart를 만들되 스냅샷 build 행 자체가 생기지 않는다 —
    # 마감된 과거 공고로 활성 스냅샷을 물리면 오늘 화면이 빈다.
    assert {result.mart_name for result in results} == {
        "org_round_summary",
        "win_rate_distribution_monthly",
        "eligibility_round",
    }
    assert _스냅샷_build_수(pipeline_services, identity["publication_id"]) == 0


def test_상세를_받다_끊긴_회차는_다음_회차의_검증이_닫고_더_이어_받지_못한다(
    pipeline_services: PipelineServices, capsys: pytest.CaptureFixture[str]
) -> None:
    """ADR 0135. 기준 release를 읽지 않는 재대조로, 다른 시험의 기준이 되지 않게 T0보다 이른 시각에 만든다."""
    listed = LIST_FIXTURE.read_bytes()
    끊긴_시각 = T0 - timedelta(days=30)
    다음_시각 = 끊긴_시각 + timedelta(days=1)
    끊긴_회차 = _발견(
        pipeline_services, round_number=24, mode="daily-reconcile", list_body=listed, as_of=끊긴_시각
    )
    다음_회차 = _발견(
        pipeline_services, round_number=25, mode="daily-reconcile", list_body=listed, as_of=다음_시각
    )
    capsys.readouterr()

    _상세까지_발행한다(pipeline_services, 다음_회차, round_number=25, at=다음_시각)

    assert _release_상태(pipeline_services, 다음_회차.source_release_id)[0] == "sealed"
    assert _release_상태(pipeline_services, 끊긴_회차.source_release_id)[0] == "failed"
    닫힘 = {
        (event["event"], event.get("source_release_id"))
        for event in map(json.loads, capsys.readouterr().err.splitlines())
    }
    assert ("superseded-release-closed", str(끊긴_회차.source_release_id)) in 닫힘
    with pytest.raises(ReleaseObservationMembershipError):
        _애플리케이션(pipeline_services, fetched_at=다음_시각).capture(
            SimpleNamespace(
                source_release_id=끊긴_회차.source_release_id,
                run_id=_정체성(24)["detail_run_id"],
                external_bid_id="5610615",
            )
        )
