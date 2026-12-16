"""참가제한지역 회차 mart가 실제 PostgreSQL에서 어떤 줄과 기간 요약을 만드는지 확인한다(#922, ADR 0121 결정 1).

core 회차를 손으로 심는다. 원본 XML 하나로는 참가제한지역·명단·낙찰 조합을 원하는 대로 만들 수 없다 — 파서와 발행
경로의 진위는 `test_project_v2.py`가 따로 본다. DB는 session 하나를 공유하므로 단언은 그 test가 만든 지역 코드로
좁힌다. 지역 코드는 test마다 다른 두 자리 접두사를 써서 시도 전체 판정(`앞 두 자리 + 000`)이 서로 섞이지 않는다.
"""

from __future__ import annotations

import dataclasses
from datetime import UTC, date, datetime
from decimal import Decimal
from statistics import median

import pytest

from eatbid.mart.build_marts import build_mart as build_and_activate
from eatbid.mart.eligibility_round import fill_eligibility_round
from eatbid.mart.models import MartBuildPlan
from eatbid.mart.postgres_repository import PsycopgMartBuildRepository
from eatbid.mart.repository import MartBuildContractError
from eatbid.source.eat.code_schemes import ELIGIBILITY_AREA

from .conftest import MigratedDatabase, PipelineServices
from .mart_seed import (
    SeededEvidence,
    code_value,
    seed_evidence,
    seed_organization,
    seed_round,
)
from .mart_support import build_mart, create_source_release, fetch_all, mart_plan

# `MART_AS_OF`(2026-08-29 14:00 KST) 기준 기간이다. 12달은 2025-08-30부터, 6달은 2026-03-01부터 그날까지다.
OPENED_IN_SIX = datetime(2026, 5, 12, 1, 0, tzinfo=UTC)
OPENED_IN_TWELVE_ONLY = datetime(2025, 11, 20, 1, 0, tzinfo=UTC)

ROUND_COLUMNS = (
    "eligibility_area_code_value_id, auction_attempt_id, result, participant_count, bid_count, "
    "below_floor_bid_count, awarded_bid_rate, above_floor_pp, joint_area, whole_sido, "
    "winner_supplier_party_id, item_class_code_value_id"
)


def _plan(services: PipelineServices) -> MartBuildPlan:
    return dataclasses.replace(
        mart_plan(create_source_release(services), mart_name="eligibility_round"),
        region_scheme=ELIGIBILITY_AREA.namespace,
    )


def _build(services: PipelineServices) -> int:
    build_id, _ = build_mart(services, _plan(services), fill_eligibility_round)
    return build_id


def _area(services: PipelineServices, code: str) -> int:
    return code_value(services, namespace=ELIGIBILITY_AREA.namespace, code=code)


def _latest_revision(services: PipelineServices, attempt_id: int) -> int:
    ((revision_id,),) = fetch_all(
        services,
        "select max(auction_revision_id) from core.auction_revision where auction_attempt_id = %s",
        (attempt_id,),
    )
    return int(revision_id)


def _link(
    services: PipelineServices, attempt_id: int, code_value_ids: list[int], *, role: str
) -> None:
    revision_id = _latest_revision(services, attempt_id)
    with services.connection.cursor() as cursor:
        for code_value_id in code_value_ids:
            cursor.execute(
                "insert into core.auction_revision_code_value "
                "(auction_revision_id, code_value_id, role) values (%s, %s, %s)",
                (revision_id, code_value_id, role),
            )
    services.connection.commit()


def _roster(
    services: PipelineServices,
    attempt_id: int,
    bids: list[tuple[SeededEvidence, Decimal]],
    *,
    opened_at: datetime,
) -> None:
    """최신 개정본에 명단 줄을 심는다. 같은 업체 근거를 두 번 주면 한 업체가 두 번 낸 회차다."""
    revision_id = _latest_revision(services, attempt_id)
    with services.connection.cursor() as cursor:
        for ordinal, (supplier, bid_rate) in enumerate(bids):
            cursor.execute(
                """
                insert into core.bid_submission
                  (auction_revision_id, auction_attempt_id, opened_at, roster_ordinal,
                   source_supplier_account_id, supplier_party_id, amount, currency, bid_rate,
                   source_status_code_value_id, observation_id)
                values (%s, %s, %s, %s, %s, %s, 1000000, 'KRW', %s, %s, %s)
                """,
                (
                    revision_id,
                    attempt_id,
                    opened_at,
                    ordinal,
                    supplier.source_supplier_account_id,
                    supplier.supplier_party_id,
                    bid_rate,
                    supplier.status_code_value_id,
                    supplier.observation_id,
                ),
            )
    services.connection.commit()


def _round(
    services: PipelineServices,
    evidence: SeededEvidence,
    *,
    organization_id: int,
    areas: list[int],
    opened_at: datetime = OPENED_IN_SIX,
    awarded_rate: Decimal | None = None,
    planned_amount: Decimal = Decimal("1000000.00"),
    bids: list[tuple[SeededEvidence, Decimal]] | None = None,
) -> int:
    attempt_id = seed_round(
        services,
        evidence,
        organization_id=organization_id,
        opened_at=opened_at,
        awarded_rate=awarded_rate,
        planned_amount=planned_amount,
    )
    _link(services, attempt_id, areas, role="eligibility_area")
    if bids:
        _roster(services, attempt_id, bids, opened_at=opened_at)
    return attempt_id


def _rows(services: PipelineServices, build_id: int, areas: list[int]) -> list[tuple]:
    return fetch_all(
        services,
        f"select {ROUND_COLUMNS} from mart.eligibility_round "
        "where build_id = %s and eligibility_area_code_value_id = any(%s) "
        "order by eligibility_area_code_value_id, auction_attempt_id",
        (build_id, areas),
    )


def test_함께_연_공고는_지역마다_한_줄이고_두_줄_모두_함께_연_공고로_표시한다(
    pipeline_services: PipelineServices,
) -> None:
    evidence = seed_evidence(pipeline_services)
    school = seed_organization(pipeline_services, "함께 연 공고 학교")
    gimhae = _area(pipeline_services, "91653")
    yangsan = _area(pipeline_services, "91330")
    joint = _round(
        pipeline_services, evidence, organization_id=school, areas=[gimhae, yangsan]
    )
    alone = _round(pipeline_services, evidence, organization_id=school, areas=[gimhae])

    rows = _rows(pipeline_services, _build(pipeline_services), [gimhae, yangsan])

    by_key = {(row[0], row[1]): row for row in rows}
    assert set(by_key) == {(gimhae, joint), (yangsan, joint), (gimhae, alone)}
    # 김해 줄은 그 코드를 포함한 공고 둘을 다 갖는다 — "그 코드 하나만"으로 세면 함께 연 공고가 빠진다(ADR 0106 결정 1).
    assert by_key[(gimhae, joint)][8] is True
    assert by_key[(yangsan, joint)][8] is True
    assert by_key[(gimhae, alone)][8] is False


def test_시도_전체_제한_코드의_줄만_시도_전체로_표시한다(
    pipeline_services: PipelineServices,
) -> None:
    evidence = seed_evidence(pipeline_services)
    school = seed_organization(pipeline_services, "시도 전체 학교")
    whole = _area(pipeline_services, "92000")
    gimhae = _area(pipeline_services, "92653")
    both = _round(
        pipeline_services, evidence, organization_id=school, areas=[whole, gimhae]
    )
    whole_only = _round(
        pipeline_services, evidence, organization_id=school, areas=[whole]
    )

    rows = _rows(pipeline_services, _build(pipeline_services), [whole, gimhae])

    flags = {(row[0], row[1]): (row[8], row[9]) for row in rows}
    assert flags == {
        (whole, both): (True, True),
        (gimhae, both): (True, False),
        (whole, whole_only): (False, True),
    }


def test_결과_갈래와_낙찰_값을_기초금액_대비_투찰률_축으로_싣는다(
    pipeline_services: PipelineServices,
) -> None:
    first = seed_evidence(pipeline_services)
    second = seed_evidence(pipeline_services)
    school = seed_organization(pipeline_services, "결과 갈래 학교")
    area = _area(pipeline_services, "93653")
    # 하한율 90, 예정가격 = 기초금액 × 0.99 → 하한선 89.1000. 낙찰 사정률 90.5 → 낙찰 값 89.5950, 차이 0.4950%p.
    awarded = _round(
        pipeline_services,
        first,
        organization_id=school,
        areas=[area],
        awarded_rate=Decimal("90.500"),
        planned_amount=Decimal("990000.00"),
        bids=[
            (first, Decimal("90.500")),
            (first, Decimal("89.900")),
            (second, Decimal("91.200")),
        ],
    )
    not_awarded = _round(
        pipeline_services,
        first,
        organization_id=school,
        areas=[area],
        bids=[(first, Decimal("89.000"))],
    )
    pending = _round(pipeline_services, first, organization_id=school, areas=[area])
    with pipeline_services.connection.cursor() as cursor:
        # 명단 계약이 있는 해석이 빈 명단을 말한 회차다. 옛 해석(null)인 회차는 판정 근거가 없다.
        cursor.execute(
            "update core.auction_revision set roster_submission_count = 0 where auction_attempt_id = %s",
            (pending,),
        )
    pipeline_services.connection.commit()
    unknown = _round(pipeline_services, first, organization_id=school, areas=[area])

    rows = {
        row[1]: row
        for row in _rows(pipeline_services, _build(pipeline_services), [area])
    }

    assert {attempt: rows[attempt][2] for attempt in rows} == {
        awarded: "awarded",
        not_awarded: "not-awarded",
        pending: "roster-pending",
        unknown: "unknown",
    }
    _, _, _, participants, bids, below, awarded_rate, above_pp, _, _, winner, _ = rows[
        awarded
    ]
    # 한 업체가 두 번 낸 회차라 참여 업체는 둘, 투찰은 셋이다. 하한율 90 미만 사정률은 하나다.
    assert (participants, bids, below) == (2, 3, 1)
    assert awarded_rate == Decimal("89.5950")
    assert above_pp == Decimal("0.4950")
    assert winner == first.supplier_party_id
    assert rows[not_awarded][3:6] == (1, 1, 1)
    assert rows[not_awarded][6] is None
    # 명단이 없는 회차는 0이 아니라 모름이다.
    assert rows[pending][3:6] == (None, None, None)
    assert rows[unknown][3:6] == (None, None, None)


def test_지역은_최신_개정본에서_읽고_낙찰은_예전_개정본의_결정도_센다(
    pipeline_services: PipelineServices,
) -> None:
    evidence = seed_evidence(pipeline_services)
    school = seed_organization(pipeline_services, "개정본 학교")
    old_area = _area(pipeline_services, "94111")
    new_area = _area(pipeline_services, "94222")
    attempt = _round(
        pipeline_services,
        evidence,
        organization_id=school,
        areas=[old_area],
        awarded_rate=Decimal("90.300"),
    )
    (external_bid_id,) = fetch_all(
        pipeline_services,
        "select external_bid_id from core.auction_attempt where auction_attempt_id = %s",
        (attempt,),
    )[0]
    # 같은 공고를 뒤에 다시 관측한 개정본이 지역을 바꾸고 낙찰 결정은 싣지 않았다.
    seed_round(
        pipeline_services,
        seed_evidence(pipeline_services),
        organization_id=school,
        opened_at=OPENED_IN_SIX,
        awarded_rate=None,
        external_bid_id=external_bid_id,
    )
    _link(pipeline_services, attempt, [new_area], role="eligibility_area")

    rows = _rows(pipeline_services, _build(pipeline_services), [old_area, new_area])

    assert [(row[0], row[1], row[2]) for row in rows] == [
        (new_area, attempt, "awarded")
    ]


def test_품목은_원자_연결이_하나일_때만_싣고_둘이면_고르지_않는다(
    pipeline_services: PipelineServices,
) -> None:
    evidence = seed_evidence(pipeline_services)
    school = seed_organization(pipeline_services, "품목 학교")
    area = _area(pipeline_services, "95653")
    beef = code_value(pipeline_services, namespace="eatbid:auction-item", code="쇠고기")
    pork = code_value(
        pipeline_services, namespace="eatbid:auction-item", code="돼지고기"
    )
    single = _round(pipeline_services, evidence, organization_id=school, areas=[area])
    _link(pipeline_services, single, [beef], role="item")
    mixed = _round(pipeline_services, evidence, organization_id=school, areas=[area])
    _link(pipeline_services, mixed, [beef, pork], role="item")

    rows = {
        row[1]: row[11]
        for row in _rows(pipeline_services, _build(pipeline_services), [area])
    }

    assert rows == {single: beef, mixed: None}


def test_기간_밖과_아직_개찰하지_않은_회차는_줄을_만들지_않는다(
    pipeline_services: PipelineServices,
) -> None:
    evidence = seed_evidence(pipeline_services)
    school = seed_organization(pipeline_services, "기간 경계 학교")
    area = _area(pipeline_services, "96653")
    # 12달의 첫날은 KST 2025-08-30이다. 그 날 00:30 KST는 들고 하루 전 23:30 KST는 빠진다.
    first_day = _round(
        pipeline_services,
        evidence,
        organization_id=school,
        areas=[area],
        opened_at=datetime(2025, 8, 29, 15, 30, tzinfo=UTC),
    )
    _round(
        pipeline_services,
        evidence,
        organization_id=school,
        areas=[area],
        opened_at=datetime(2025, 8, 29, 14, 30, tzinfo=UTC),
    )
    # build `as_of`(05:00 UTC) 뒤에 열리는 회차다.
    _round(
        pipeline_services,
        evidence,
        organization_id=school,
        areas=[area],
        opened_at=datetime(2026, 8, 29, 6, 0, tzinfo=UTC),
    )

    rows = _rows(pipeline_services, _build(pipeline_services), [area])

    assert [row[1] for row in rows] == [first_day]


def test_가운데값은_짝수_표본에서도_두_가운데의_정확한_평균이고_낙찰_회차만_센다(
    pipeline_services: PipelineServices,
) -> None:
    suppliers = [seed_evidence(pipeline_services) for _ in range(4)]
    school = seed_organization(pipeline_services, "가운데값 학교")
    area = _area(pipeline_services, "97653")
    # 낙찰 넷: 참여 3·4·4·3 → 가운데 3.5(정수 나눗셈이면 3), 사정률 90.101·90.102·90.104·90.107.
    for rate, count in (("90.101", 3), ("90.102", 4), ("90.104", 4), ("90.107", 3)):
        _round(
            pipeline_services,
            suppliers[0],
            organization_id=school,
            areas=[area],
            awarded_rate=Decimal(rate),
            bids=[(supplier, Decimal(rate)) for supplier in suppliers[:count]],
        )
    # 유찰 회차의 참여 1은 "보통 참여"에 들지 않는다.
    _round(
        pipeline_services,
        suppliers[0],
        organization_id=school,
        areas=[area],
        bids=[(suppliers[0], Decimal("89.000"))],
    )

    build_id = _build(pipeline_services)

    ((round_count, awarded_count, participant_median, rate_median, pp_median),) = (
        fetch_all(
            pipeline_services,
            "select round_count, awarded_round_count, participant_count_median, "
            "awarded_bid_rate_median, above_floor_pp_median "
            "from mart.eligibility_area_period_summary "
            "where build_id = %s and eligibility_area_code_value_id = %s and period = '12m'",
            (build_id, area),
        )
    )
    assert (round_count, awarded_count) == (5, 4)
    assert participant_median == Decimal("3.5")
    # 예정가격 = 기초금액이라 낙찰 값은 사정률 그대로다. 두 가운데 90.1020·90.1040의 평균.
    assert (
        rate_median
        == median([Decimal("90.1020"), Decimal("90.1040")])
        == Decimal("90.1030")
    )
    assert pp_median == Decimal("0.1030")


def test_고정_기간_요약은_회차_줄을_그_자리에서_센_값과_같다(
    pipeline_services: PipelineServices,
) -> None:
    suppliers = [seed_evidence(pipeline_services) for _ in range(3)]
    schools = [
        seed_organization(pipeline_services, f"요약 학교 {index}") for index in range(3)
    ]
    area = _area(pipeline_services, "98653")
    other = _area(pipeline_services, "98330")
    plan = [
        (
            schools[0],
            OPENED_IN_SIX,
            "90.200",
            [(suppliers[0], "90.200"), (suppliers[1], "89.500")],
        ),
        (schools[0], OPENED_IN_SIX, None, [(suppliers[2], "88.000")]),
        (schools[1], OPENED_IN_SIX, "90.900", [(suppliers[1], "90.900")]),
        (
            schools[2],
            OPENED_IN_TWELVE_ONLY,
            "91.300",
            [(suppliers[0], "91.300"), (suppliers[2], "92.000")],
        ),
        (schools[2], OPENED_IN_TWELVE_ONLY, None, None),
    ]
    for school, opened_at, awarded_rate, bids in plan:
        _round(
            pipeline_services,
            suppliers[0],
            organization_id=school,
            areas=[area, other] if opened_at == OPENED_IN_TWELVE_ONLY else [area],
            opened_at=opened_at,
            awarded_rate=None if awarded_rate is None else Decimal(awarded_rate),
            bids=None if bids is None else [(s, Decimal(r)) for s, r in bids],
        )

    build_id = _build(pipeline_services)

    summary = fetch_all(
        pipeline_services,
        """
        select eligibility_area_code_value_id, period, period_from_kst, period_through_kst,
               round_count, organization_count, awarded_round_count, participant_count_median,
               awarded_bid_rate_median, above_floor_pp_median, bid_count, below_floor_bid_count
          from mart.eligibility_area_period_summary
         where build_id = %s and eligibility_area_code_value_id = any(%s)
         order by 1, 2
        """,
        (build_id, [area, other]),
    )
    # 같은 줄을 질의가 그 자리에서 센 값이다. A1의 조건 질의가 이 꼴로 센다.
    recount = fetch_all(
        pipeline_services,
        """
        with periods (period, from_kst, through_kst) as (
          values ('12m', date '2025-08-30', date '2026-08-29'),
                 ('6m', date '2026-03-01', date '2026-08-29')
        )
        select r.eligibility_area_code_value_id, p.period, p.from_kst, p.through_kst,
               count(*)::int, count(distinct r.organization_id)::int,
               count(*) filter (where r.result = 'awarded')::int,
               round((percentile_cont(0.5) within group (order by r.participant_count)
                 filter (where r.result = 'awarded'))::numeric, 1),
               round((percentile_cont(0.5) within group (order by r.awarded_bid_rate)
                 filter (where r.result = 'awarded'))::numeric, 4),
               round((percentile_cont(0.5) within group (order by r.above_floor_pp)
                 filter (where r.result = 'awarded'))::numeric, 4),
               coalesce(sum(r.bid_count) filter (where r.below_floor_bid_count is not null), 0)::int,
               coalesce(sum(r.below_floor_bid_count), 0)::int
          from mart.eligibility_round r
          join periods p
            on (r.opened_at at time zone 'Asia/Seoul')::date between p.from_kst and p.through_kst
         where r.build_id = %s and r.eligibility_area_code_value_id = any(%s)
         group by 1, 2, 3, 4
         order by 1, 2
        """,
        (build_id, [area, other]),
    )
    # 6달에 회차가 없는 지역도 0과 없음의 줄을 갖는다 — 줄이 없으면 "그 지역이 이 build에 없다"와 구분되지 않는다.
    zero_other = (
        other,
        "6m",
        date(2026, 3, 1),
        date(2026, 8, 29),
        0,
        0,
        0,
        None,
        None,
        None,
        0,
        0,
    )
    assert summary == sorted([*recount, zero_other], key=lambda row: (row[0], row[1]))
    by_period = {(row[0], row[1]): row for row in summary}
    assert by_period[(area, "12m")][4:7] == (5, 3, 3)
    assert by_period[(area, "6m")][4:7] == (3, 2, 2)


def test_다른_지역_체계를_선언한_계획은_빈_build로_올리지_않고_끊는다(
    pipeline_services: PipelineServices,
) -> None:
    plan = mart_plan(
        create_source_release(pipeline_services), mart_name="eligibility_round"
    )

    with pytest.raises(MartBuildContractError):
        fill_eligibility_round(pipeline_services.connection, plan=plan, build_id=1)


def test_한_build의_줄과_요약은_함께_활성이_되고_채우다_끊기면_함께_되감긴다(
    pipeline_services: PipelineServices, migrated_db: MigratedDatabase
) -> None:
    evidence = seed_evidence(pipeline_services)
    school = seed_organization(pipeline_services, "원자성 학교")
    area = _area(pipeline_services, "99653")
    _round(
        pipeline_services,
        evidence,
        organization_id=school,
        areas=[area],
        awarded_rate=Decimal("90.400"),
        bids=[(evidence, Decimal("90.400"))],
    )
    healthy = build_and_activate(
        _plan(pipeline_services),
        PsycopgMartBuildRepository(
            pipeline_services.connection,
            migrated_db.connect,
            {"eligibility_round": fill_eligibility_round},
        ),
        failure_category="CONFIGURATION",
    )

    def broken(connection: object, *, plan: MartBuildPlan, build_id: int) -> int:
        fill_eligibility_round(connection, plan=plan, build_id=build_id)
        raise RuntimeError("채우다 끊김")

    failing_plan = _plan(pipeline_services)
    with pytest.raises(RuntimeError):
        build_and_activate(
            failing_plan,
            PsycopgMartBuildRepository(
                pipeline_services.connection,
                migrated_db.connect,
                {"eligibility_round": broken},
            ),
            failure_category="CONFIGURATION",
        )

    ((failed_build, status),) = fetch_all(
        pipeline_services,
        "select build_id, status from mart.build where source_release_id = %s",
        (failing_plan.source_release_id,),
    )
    assert status == "failed"
    counts = fetch_all(
        pipeline_services,
        "select (select count(*) from mart.eligibility_round where build_id = %(b)s), "
        "(select count(*) from mart.eligibility_area_period_summary where build_id = %(b)s)",
        {"b": failed_build},
    )
    assert counts == [(0, 0)]
    # 앞 build는 그대로 활성이고 두 표를 함께 갖는다.
    ((active, region_scheme, row_count),) = fetch_all(
        pipeline_services,
        "select build_id, region_scheme, row_count from mart.build "
        "where mart_name = 'eligibility_round' and status = 'active'",
    )
    assert active == healthy.build_id
    assert region_scheme == ELIGIBILITY_AREA.namespace
    stored = fetch_all(
        pipeline_services,
        "select (select count(*) from mart.eligibility_round where build_id = %(b)s), "
        "(select count(*) from mart.eligibility_area_period_summary "
        "  where build_id = %(b)s and eligibility_area_code_value_id = %(a)s)",
        {"b": active, "a": area},
    )
    assert stored[0][0] == row_count
    assert stored[0][1] == 2


def test_줄마다_최신_개정본의_마감_시각을_싣는다(pipeline_services: PipelineServices) -> None:
    # 참가 가능 지역 미리보기가 하루별 마감 공고 수를 core 대신 이 줄에서 센다(#1014, ADR 0125). 지역 줄마다 같은 공고의 마감이다.
    evidence = seed_evidence(pipeline_services)
    school = seed_organization(pipeline_services, "마감 시각 학교")
    first = _area(pipeline_services, "93101")
    second = _area(pipeline_services, "93102")
    attempt = _round(pipeline_services, evidence, organization_id=school, areas=[first, second])
    no_deadline = _round(pipeline_services, evidence, organization_id=school, areas=[first])
    deadline = datetime(2026, 5, 11, 5, 0, tzinfo=UTC)
    with pipeline_services.connection.cursor() as cursor:
        cursor.execute(
            "update core.auction_revision set deadline_at = %s where auction_attempt_id = %s",
            (deadline, attempt),
        )
    pipeline_services.connection.commit()

    rows = fetch_all(
        pipeline_services,
        "select eligibility_area_code_value_id, auction_attempt_id, deadline_at from mart.eligibility_round "
        "where build_id = %s and eligibility_area_code_value_id = any(%s) order by 1, 2",
        (_build(pipeline_services), [first, second]),
    )

    assert rows == [(first, attempt, deadline), (first, no_deadline, None), (second, attempt, deadline)]
