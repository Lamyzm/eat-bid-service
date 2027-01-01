"""업체 12달 합계가 같은 build의 공고×업체 줄과 같은 수인지, 지역과 품목, 높은 투찰을 어떻게 세는지 실제 PostgreSQL에서 확인한다(ADR 0157).

`MART_AS_OF`(2026-08-29 14:00 KST) 기준이라 기간은 2025-08-01부터 2026-07-31까지다. DB는 session 하나를 공유하므로 단언은 그 test가 만든 업체로 좁힌다.
"""

from __future__ import annotations

from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, date, datetime
from decimal import Decimal

from eatbid.learned_pick.target_notice import TARGET_FLOOR_RATE
from eatbid.mart.firm_round import fill_firm_round_entry

from .conftest import PipelineServices
from .mart_firm_seed import seed_firm_round
from .mart_seed import SeededEvidence, code_value, seed_evidence, seed_organization
from .mart_support import build_mart, create_source_release, fetch_all, mart_plan

FIRST_DAY = datetime(2025, 7, 31, 15, 30, tzinfo=UTC)  # 2025-08-01 00:30 KST
DAY_BEFORE = datetime(2025, 7, 31, 14, 30, tzinfo=UTC)  # 2025-07-31 23:30 KST
LAST_DAY = datetime(2026, 7, 31, 14, 30, tzinfo=UTC)  # 2026-07-31 23:30 KST
THIS_MONTH = datetime(2026, 7, 31, 15, 30, tzinfo=UTC)  # 2026-08-01 00:30 KST

ABOVE = Decimal("91.000")
BELOW = Decimal("89.000")
WON = Decimal("90.500")


def _build(services: PipelineServices) -> int:
    build_id, _ = build_mart(
        services,
        mart_plan(create_source_release(services), mart_name="firm_round_entry"),
        fill_firm_round_entry,
    )
    return build_id


def _summary(
    services: PipelineServices, build_id: int, firm: SeededEvidence, columns: str
) -> tuple:
    rows = fetch_all(
        services,
        f"select {columns} from mart.firm_period_summary "
        "where build_id = %s and supplier_party_id = %s",
        (build_id, firm.supplier_party_id),
    )
    assert len(rows) == 1
    return rows[0]


def _area(services: PipelineServices, code: str) -> int:
    return code_value(services, namespace="eat:eligibility-area", code=code)


def _item(services: PipelineServices, code: str) -> int:
    return code_value(services, namespace="eatbid:auction-item", code=code)


@contextmanager
def _high_bid_multiplier(
    services: PipelineServices, multiplier: Decimal
) -> Iterator[None]:
    """운영자가 정한 배수 한 줄을 두고, 다른 시험이 보지 않게 끝나면 지운다."""
    with services.connection.cursor() as cursor:
        cursor.execute(
            """
            with actor as (insert into app.principal default values returning principal_id)
            insert into app.operator_firm_list_rule_change
              (minimum_bid_count, minimum_average_award_count, award_share_below, active_within_days,
               high_bid_floor_multiplier, single_seat_share, excluded_area_code_value_ids,
               changed_by_principal_id, changed_at)
            select 7, 1.5, 0.4, 11, %s, 0.6, '{}', principal_id, now() from actor
            returning operator_firm_list_rule_change_id
            """,
            (multiplier,),
        )
        row = cursor.fetchone()
    services.connection.commit()
    assert row is not None
    try:
        yield
    finally:
        with services.connection.cursor() as cursor:
            cursor.execute(
                "delete from app.operator_firm_list_rule_change where operator_firm_list_rule_change_id = %s",
                row,
            )
        services.connection.commit()


def test_합계는_같은_build의_공고_줄에서_다시_센_수와_모든_업체에서_같다(
    pipeline_services: PipelineServices,
) -> None:
    services = pipeline_services
    mine = seed_evidence(services)
    rival = seed_evidence(services)
    third = seed_evidence(services)
    school = seed_organization(services, "합계 학교")
    won = seed_firm_round(
        services,
        mine,
        [(mine, WON, "옛 예시푸드"), (rival, ABOVE, None), (third, BELOW, None)],
        organization_id=school,
        opened_at=FIRST_DAY,
        awarded_rate=WON,
        effective_amount=Decimal("895950.00"),
    )
    # 바로 다음 값이 같은 업체 둘은 모두 센다. 그보다 높은 업체는 세지 않는다.
    seed_firm_round(
        services,
        rival,
        [(rival, WON, None), (mine, ABOVE, "예시푸드"), (third, ABOVE, None)],
        organization_id=school,
        opened_at=LAST_DAY,
        awarded_rate=WON,
        effective_amount=Decimal("895950.00"),
    )
    seed_firm_round(
        services,
        rival,
        [(rival, WON, None), (third, Decimal("90.900"), None), (mine, ABOVE, None)],
        organization_id=school,
        awarded_rate=WON,
    )
    seed_firm_round(
        services,
        rival,
        [(rival, WON, None), (mine, BELOW, None)],
        organization_id=school,
        awarded_rate=WON,
    )
    # 기간 밖(첫날 전, 이번 달)과 유찰은 세지 않는다.
    for opened_at in (DAY_BEFORE, THIS_MONTH):
        seed_firm_round(
            services,
            mine,
            [(mine, WON, "기간 밖 상호")],
            organization_id=school,
            opened_at=opened_at,
            awarded_rate=WON,
        )
    seed_firm_round(services, mine, [(mine, ABOVE, None)], organization_id=school)
    assert won

    build_id = _build(services)

    assert _summary(
        services,
        build_id,
        mine,
        "period_from_kst, period_through_kst, bid_count, awarded_count, round(average_award_count, 4), "
        "next_rank_count, below_floor_count, awarded_amount, currency, last_opened_at, supplier_label",
    ) == (
        date(2025, 8, 1),
        date(2026, 7, 31),
        4,
        1,
        Decimal("1.5000"),  # 1/3 + 1/3 + 1/3 + 1/2
        1,
        1,
        Decimal("895950.00"),
        "KRW",
        LAST_DAY,
        "예시푸드",
    )
    # 금액을 관측하지 못한 낙찰이 하나라도 있으면 합을 모르는 것이다.
    assert _summary(
        services, build_id, rival, "awarded_count, awarded_amount, currency"
    ) == (3, None, None)
    assert _summary(services, build_id, third, "next_rank_count, awarded_amount") == (
        2,
        Decimal("0.00"),
    )
    # 화면과 기록이 같은 수를 말하려면 합계가 줄에서 다시 센 수와 모든 업체에서 같아야 한다.
    different = fetch_all(
        services,
        """
        select coalesce(summary.supplier_party_id, counted.supplier_party_id)
          from (select * from mart.firm_period_summary where build_id = %(build_id)s) as summary
          full join (
            select supplier_party_id, count(*) as bids,
                   count(*) filter (where result = 'awarded') as wins,
                   count(*) filter (where result = 'below-floor') as below,
                   round(sum(1::numeric / roster_size), 10) as average,
                   max(opened_at) as last_opened_at
              from mart.firm_round_entry
             where build_id = %(build_id)s
               and result in ('awarded', 'above-floor', 'below-floor')
               and (opened_at at time zone 'Asia/Seoul')::date between '2025-08-01' and '2026-07-31'
             group by supplier_party_id
          ) as counted using (supplier_party_id)
         where (summary.bid_count, summary.awarded_count, summary.below_floor_count,
                round(summary.average_award_count, 10), summary.last_opened_at)
               is distinct from (counted.bids, counted.wins, counted.below, counted.average, counted.last_opened_at)
        """,
        {"build_id": build_id},
    )
    assert different == []


def test_넣은_자리는_열린_지역마다_세고_도_전체는_자리로_세지_않는다(
    pipeline_services: PipelineServices,
) -> None:
    services = pipeline_services
    firm = seed_evidence(services)
    province_only = seed_evidence(services)
    school = seed_organization(services, "자리 학교")
    gimhae, jinju = _area(services, "15653"), _area(services, "15714")
    province = _area(services, "15000")
    # 시도 하나가 자리 하나인 시도는 구 코드로 열려도 그 시도 `전체`가 자리다.
    seoul, district, other_district = (
        _area(services, code) for code in ("01000", "01005", "01007")
    )
    for areas in (
        (gimhae, jinju),
        (jinju,),
        (province,),
        (district, other_district),
        (),
    ):
        seed_firm_round(
            services,
            firm,
            [(firm, WON, None)],
            organization_id=school,
            awarded_rate=WON,
            eligibility_area_code_value_ids=areas,
        )
    seed_firm_round(
        services,
        province_only,
        [(province_only, WON, None)],
        organization_id=school,
        awarded_rate=WON,
        eligibility_area_code_value_ids=(province,),
    )

    build_id = _build(services)

    columns = "bid_count, seat_area_code_value_ids, main_area_code_value_id, main_area_bid_count"
    assert _summary(services, build_id, firm, columns) == (
        5,
        sorted((gimhae, jinju, seoul)),
        jinju,
        2,
    )
    assert _summary(services, build_id, province_only, columns) == (1, [], None, None)


def test_품목은_하나인_공고와_여럿인_공고와_모르는_공고를_나눠_센다(
    pipeline_services: PipelineServices,
) -> None:
    services = pipeline_services
    firm = seed_evidence(services)
    school = seed_organization(services, "품목 학교")
    meat, rice = (_item(services, code) for code in ("육류", "곡류"))
    # 글이 없거나 모르는 낱말이 섞인 공고는 품목을 모르는 공고다. 아는 낱말 하나만 보고 육류 공고로 세지 않는다.
    for label in (
        "육류",
        "육류",
        "수산물",
        "곡류",
        "곡류",
        "곡류",
        "육류 , 수산물",
        "육류 , 모르는품목",
        None,
    ):
        seed_firm_round(
            services,
            firm,
            [(firm, WON, None)],
            organization_id=school,
            awarded_rate=WON,
            item_label=label,
        )

    assert _summary(
        services,
        _build(services),
        firm,
        "bid_count, single_item_bid_count, several_item_bid_count, first_item_code_value_id, "
        "first_item_bid_count, second_item_code_value_id, second_item_bid_count",
    ) == (9, 6, 1, rice, 3, meat, 2)


def test_높은_투찰은_운영자가_배수를_정했을_때만_세고_쓸_수_없는_하한율은_가르지_않는다(
    pipeline_services: PipelineServices,
) -> None:
    services = pipeline_services
    firm = seed_evidence(services)
    rival = seed_evidence(services)
    school = seed_organization(services, "높은 투찰 학교")
    # 하한율 90에 배수 1.02면 91.8을 넘어야 높은 투찰이다. 예정가격이 기초금액과 같아 값이 그대로 옮겨진다.
    for bids, awarded, floor in (
        ([(rival, WON, None), (firm, Decimal("95.000"), None)], WON, Decimal("90.000")),
        ([(rival, WON, None), (firm, Decimal("91.800"), None)], WON, Decimal("90.000")),
        ([(rival, WON, None), (firm, Decimal("95.000"), None)], WON, Decimal("0.001")),
    ):
        seed_firm_round(
            services,
            rival,
            bids,
            organization_id=school,
            awarded_rate=awarded,
            floor_rate=floor,
            planned_amount=Decimal("1000000.00"),
        )
    seed_firm_round(
        services,
        firm,
        [(firm, Decimal("96.000"), None)],
        organization_id=school,
        awarded_rate=Decimal("96.000"),
        planned_amount=Decimal("1000000.00"),
    )
    columns = (
        "bid_count, high_bid_floor_multiplier, high_bid_count, high_bid_awarded_count, "
        "round(high_bid_average_award_count, 2)"
    )

    assert _summary(services, _build(services), firm, columns) == (
        4,
        None,
        None,
        None,
        None,
    )
    with _high_bid_multiplier(services, Decimal("1.0200")):
        assert _summary(services, _build(services), firm, columns) == (
            4,
            Decimal("1.0200"),
            2,
            1,
            Decimal("1.50"),
        )


def test_추천을_받을_수_있는_공고는_값을_내는_하한율만_세고_모르는_하한율은_따로_센다(
    pipeline_services: PipelineServices,
) -> None:
    services = pipeline_services
    firm = seed_evidence(services)
    rival = seed_evidence(services)
    school = seed_organization(services, "추천 공고 학교")
    value_floor = Decimal(TARGET_FLOOR_RATE)
    # 개찰일이 기간 밖이면 하한율이 맞아도 세지 않는다. 하한율을 모르는 공고는 낙찰일 때만 결과가 정해져 투찰 수에 든다.
    for bidder, floor, opened_at in (
        (rival, value_floor, FIRST_DAY),
        (firm, value_floor, LAST_DAY),
        (rival, value_floor, THIS_MONTH),
        (rival, value_floor - 2, FIRST_DAY),
        (firm, None, FIRST_DAY),
        (rival, None, FIRST_DAY),
    ):
        bids = [(bidder, WON, None)]
        if bidder is rival:
            bids.append((firm, ABOVE, None))
        seed_firm_round(
            services,
            bidder,
            bids,
            organization_id=school,
            opened_at=opened_at,
            awarded_rate=WON,
            floor_rate=floor,
        )

    build_id = _build(services)

    columns = "bid_count, recommendable_bid_count, unknown_floor_bid_count"
    assert _summary(services, build_id, firm, columns) == (4, 2, 1)


def test_회차가_기간에_하나도_없는_업체는_줄이_없다(
    pipeline_services: PipelineServices,
) -> None:
    services = pipeline_services
    firm = seed_evidence(services)
    seed_firm_round(
        services,
        firm,
        [(firm, WON, None)],
        organization_id=seed_organization(services, "옛 학교"),
        opened_at=DAY_BEFORE,
        awarded_rate=WON,
    )

    build_id = _build(services)

    assert (
        fetch_all(
            services,
            "select 1 from mart.firm_period_summary where build_id = %s and supplier_party_id = %s",
            (build_id, firm.supplier_party_id),
        )
        == []
    )
