"""업체 회차 mart가 실제 PostgreSQL에서 어떤 공고×업체 줄을 만드는지 확인한다(#935, ADR 0099).

core 회차와 명단을 손으로 심는다. 원본 XML 하나로는 상호 변경·여러 번 낸 투찰·낙찰 조합을 원하는 대로 만들 수 없다 —
파서와 발행 경로의 진위는 `test_project_v2.py`가 따로 본다. DB는 session 하나를 공유하므로 단언은 그 test가 만든 업체로
좁힌다(업체는 `seed_evidence`마다 새로 생긴다).
"""

from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal

from eatbid.mart.firm_round import fill_firm_round_entry
from eatbid.mart.org_round_summary import fill_org_round_summary

from .conftest import PipelineServices
from .mart_seed import SeededEvidence, seed_evidence, seed_organization, seed_round
from .mart_support import build_mart, create_source_release, fetch_all, mart_plan

# `MART_AS_OF`(2026-08-29 14:00 KST) 기준이다. 24달 창은 개찰 KST 날짜 2024-08-30부터 그날까지다.
OPENED = datetime(2026, 5, 12, 1, 0, tzinfo=UTC)
FIRST_DAY_IN_WINDOW = datetime(2024, 8, 29, 15, 30, tzinfo=UTC)  # 2024-08-30 00:30 KST
LAST_DAY_OUT_OF_WINDOW = datetime(
    2024, 8, 29, 14, 30, tzinfo=UTC
)  # 2024-08-29 23:30 KST

ENTRY_COLUMNS = (
    "supplier_party_id, auction_attempt_id, result, roster_size, submission_count, bid_base_rate, "
    "day_floor_bid_rate, awarded_bid_rate, winner_supplier_party_id, supplier_label"
)


def _build(
    services: PipelineServices,
    filler=fill_firm_round_entry,
    mart_name="firm_round_entry",
) -> int:
    build_id, _ = build_mart(
        services,
        mart_plan(create_source_release(services), mart_name=mart_name),
        filler,
    )
    return build_id


def _latest_revision(services: PipelineServices, attempt_id: int) -> int:
    ((revision_id,),) = fetch_all(
        services,
        "select max(auction_revision_id) from core.auction_revision where auction_attempt_id = %s",
        (attempt_id,),
    )
    return int(revision_id)


def _roster(
    services: PipelineServices,
    attempt_id: int,
    bids: list[tuple[SeededEvidence, Decimal, str | None]],
    *,
    opened_at: datetime,
) -> None:
    """최신 개정본에 명단 줄을 순서대로 심는다. 첫 줄이 순번 0 — `seed_round`의 낙찰 결정이 가리키는 줄이다."""
    revision_id = _latest_revision(services, attempt_id)
    with services.connection.cursor() as cursor:
        for ordinal, (supplier, bid_rate, label) in enumerate(bids):
            cursor.execute(
                """
                insert into core.bid_submission
                  (auction_revision_id, auction_attempt_id, opened_at, roster_ordinal,
                   source_supplier_account_id, supplier_party_id, amount, currency, bid_rate,
                   source_status_code_value_id, observation_id, supplier_label)
                values (%s, %s, %s, %s, %s, %s, 1000000, 'KRW', %s, %s, %s, %s)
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
                    label,
                ),
            )
    services.connection.commit()


def _round(
    services: PipelineServices,
    awardee: SeededEvidence,
    bids: list[tuple[SeededEvidence, Decimal, str | None]],
    *,
    organization_id: int,
    opened_at: datetime = OPENED,
    awarded_rate: Decimal | None = None,
    planned_amount: Decimal = Decimal("990000.00"),
    floor_rate: Decimal | None = Decimal("90.000"),
    external_bid_id: str | None = None,
) -> int:
    attempt_id = seed_round(
        services,
        awardee,
        organization_id=organization_id,
        opened_at=opened_at,
        awarded_rate=awarded_rate,
        planned_amount=planned_amount,
        floor_rate=floor_rate,
        external_bid_id=external_bid_id,
    )
    if bids:
        _roster(services, attempt_id, bids, opened_at=opened_at)
    return attempt_id


def _rows(
    services: PipelineServices, build_id: int, firms: list[int]
) -> dict[tuple[int, int], tuple]:
    rows = fetch_all(
        services,
        f"select {ENTRY_COLUMNS} from mart.firm_round_entry "
        "where build_id = %s and supplier_party_id = any(%s) "
        "order by supplier_party_id, opened_at, auction_attempt_id",
        (build_id, firms),
    )
    return {(int(row[0]), int(row[1])): row for row in rows}


def test_결과_갈래와_값을_업체마다_기초금액_대비_투찰률_축으로_싣는다(
    pipeline_services: PipelineServices,
) -> None:
    winner = seed_evidence(pipeline_services)
    above = seed_evidence(pipeline_services)
    below = seed_evidence(pipeline_services)
    school = seed_organization(pipeline_services, "결과 갈래 학교")
    # 하한율 90, 예정가격 = 기초금액 × 0.99 → 하한선 89.1000. 낙찰 사정률 90.5 → 낙찰 값 89.5950.
    awarded = _round(
        pipeline_services,
        winner,
        [
            (winner, Decimal("90.500"), "낙찰상회"),
            (above, Decimal("91.200"), "위상회"),
            (below, Decimal("89.000"), "아래상회"),
        ],
        organization_id=school,
        awarded_rate=Decimal("90.500"),
    )
    not_awarded = _round(
        pipeline_services,
        winner,
        [(above, Decimal("90.100"), "위상회")],
        organization_id=school,
    )
    # 낙찰은 다른 업체인데 하한율이 없으면 하한 위아래를 가를 근거가 없다.
    no_floor = _round(
        pipeline_services,
        winner,
        [(winner, Decimal("90.500"), None), (above, Decimal("91.000"), None)],
        organization_id=school,
        awarded_rate=Decimal("90.500"),
        floor_rate=None,
    )

    rows = _rows(
        pipeline_services,
        _build(pipeline_services),
        [winner.supplier_party_id, above.supplier_party_id, below.supplier_party_id],
    )

    assert rows[(winner.supplier_party_id, awarded)][2:] == (
        "awarded",
        3,
        1,
        Decimal("89.5950"),
        Decimal("89.1000"),
        Decimal("89.5950"),
        winner.supplier_party_id,
        "낙찰상회",
    )
    assert rows[(above.supplier_party_id, awarded)][2:6] == (
        "above-floor",
        3,
        1,
        Decimal("90.2880"),
    )
    assert rows[(below.supplier_party_id, awarded)][2] == "below-floor"
    # 낙찰 결정이 없는 공고는 낙찰 업체도 낙찰 값도 없다.
    assert rows[(above.supplier_party_id, not_awarded)][2] == "not-awarded"
    assert rows[(above.supplier_party_id, not_awarded)][7:9] == (None, None)
    assert rows[(above.supplier_party_id, no_floor)][2] == "unknown"
    assert rows[(above.supplier_party_id, no_floor)][6] is None
    assert rows[(winner.supplier_party_id, no_floor)][2] == "awarded"


def test_이름_바뀐_업체는_한_정체성으로_묶이고_줄마다_그때의_상호를_갖는다(
    pipeline_services: PipelineServices,
) -> None:
    renamed = seed_evidence(pipeline_services)
    namesake = seed_evidence(pipeline_services)
    school = seed_organization(pipeline_services, "상호 변경 학교")
    before = _round(
        pipeline_services,
        renamed,
        [(renamed, Decimal("90.400"), "옛상호축산")],
        organization_id=school,
        opened_at=datetime(2025, 3, 4, 1, 0, tzinfo=UTC),
    )
    after = _round(
        pipeline_services,
        renamed,
        [
            (renamed, Decimal("90.600"), "새상호푸드"),
            (namesake, Decimal("91.000"), "옛상호축산"),
        ],
        organization_id=school,
    )

    rows = _rows(
        pipeline_services,
        _build(pipeline_services),
        [renamed.supplier_party_id, namesake.supplier_party_id],
    )

    # 상호가 바뀌어도 업체는 숫자 id 하나다. 이름으로 묶지 않으므로 옛 상호를 쓰는 다른 업체와 섞이지 않는다(AGENTS 2).
    assert {key: row[9] for key, row in rows.items()} == {
        (renamed.supplier_party_id, before): "옛상호축산",
        (renamed.supplier_party_id, after): "새상호푸드",
        (namesake.supplier_party_id, after): "옛상호축산",
    }


def test_한_업체가_여러_번_낸_공고는_한_줄이고_낙찰된_투찰을_대표로_싣는다(
    pipeline_services: PipelineServices,
) -> None:
    firm = seed_evidence(pipeline_services)
    other = seed_evidence(pipeline_services)
    school = seed_organization(pipeline_services, "여러 번 낸 학교")
    attempt = _round(
        pipeline_services,
        firm,
        [
            (firm, Decimal("90.500"), "두번상회"),
            (firm, Decimal("92.000"), "두번상회"),
            (other, Decimal("91.000"), "다른상회"),
        ],
        organization_id=school,
        awarded_rate=Decimal("90.500"),
    )

    rows = _rows(
        pipeline_services,
        _build(pipeline_services),
        [firm.supplier_party_id, other.supplier_party_id],
    )

    # 명단 크기는 업체 수(둘)이고 이 업체가 낸 수는 둘이다. 값은 두 투찰의 평균이 아니라 낙찰된 투찰이다.
    assert rows[(firm.supplier_party_id, attempt)][2:6] == (
        "awarded",
        2,
        2,
        Decimal("89.5950"),
    )
    assert rows[(other.supplier_party_id, attempt)][3:5] == (2, 1)


def test_최신_개정본_명단만_읽고_낙찰자는_같은_core의_회차_요약과_같다(
    pipeline_services: PipelineServices,
) -> None:
    stale = seed_evidence(pipeline_services)
    current = seed_evidence(pipeline_services)
    school = seed_organization(pipeline_services, "개정본 학교")
    external = f"firm-round-revision-{stale.supplier_party_id}"
    # 옛 개정본 명단에는 stale 업체만 있고 그 업체가 낙찰이다. 새 개정본은 명단과 낙찰이 current 업체로 바뀌었다.
    _round(
        pipeline_services,
        stale,
        [(stale, Decimal("90.300"), "옛명단상회")],
        organization_id=school,
        awarded_rate=Decimal("90.300"),
        external_bid_id=external,
    )
    attempt = _round(
        pipeline_services,
        current,
        [
            (current, Decimal("90.700"), "새명단상회"),
            (stale, Decimal("92.000"), "옛명단상회"),
        ],
        organization_id=school,
        awarded_rate=Decimal("90.700"),
        external_bid_id=external,
    )

    firm_build = _build(pipeline_services)
    summary_build = _build(
        pipeline_services, fill_org_round_summary, "org_round_summary"
    )
    rows = _rows(
        pipeline_services,
        firm_build,
        [stale.supplier_party_id, current.supplier_party_id],
    )

    assert {key[0]: row[2] for key, row in rows.items() if key[1] == attempt} == {
        current.supplier_party_id: "awarded",
        stale.supplier_party_id: "above-floor",
    }
    ((summary_winner,),) = fetch_all(
        pipeline_services,
        "select winner_supplier_party_id from mart.org_round_summary "
        "where build_id = %s and auction_attempt_id = %s",
        (summary_build, attempt),
    )
    # 두 mart가 같은 공고에 다른 낙찰자를 내면 업체 상세와 학교 페이지가 다른 사실을 말한다(ADR 0099 결정 2).
    assert {row[8] for key, row in rows.items() if key[1] == attempt} == {
        summary_winner
    }


def test_24달_창_밖과_개찰이_45일_넘게_늦은_공고는_싣지_않는다(
    pipeline_services: PipelineServices,
) -> None:
    firm = seed_evidence(pipeline_services)
    school = seed_organization(pipeline_services, "기간 경계 학교")
    inside = _round(
        pipeline_services,
        firm,
        [(firm, Decimal("90.500"), None)],
        organization_id=school,
        opened_at=FIRST_DAY_IN_WINDOW,
    )
    _round(
        pipeline_services,
        firm,
        [(firm, Decimal("90.500"), None)],
        organization_id=school,
        opened_at=LAST_DAY_OUT_OF_WINDOW,
    )
    gap = _round(
        pipeline_services,
        firm,
        [(firm, Decimal("90.500"), None)],
        organization_id=school,
    )
    with pipeline_services.connection.cursor() as cursor:
        # 공고가 개찰보다 50일 앞이면 원천 입력 오류로 보고 회차 요약처럼 격리한다(EAT-199).
        cursor.execute(
            "update core.auction_revision set announced_at = opened_at - interval '50 days' "
            "where auction_attempt_id = %s",
            (gap,),
        )
    pipeline_services.connection.commit()

    rows = _rows(pipeline_services, _build(pipeline_services), [firm.supplier_party_id])

    assert set(rows) == {(firm.supplier_party_id, inside)}


def test_자리값이_섞인_사정률은_값만_비우고_줄과_판정은_남긴다(
    pipeline_services: PipelineServices,
) -> None:
    winner = seed_evidence(pipeline_services)
    garbled = seed_evidence(pipeline_services)
    school = seed_organization(pipeline_services, "자리값 학교")
    attempt = _round(
        pipeline_services,
        winner,
        [
            (winner, Decimal("90.500"), None),
            (garbled, Decimal("123456789012.000"), None),
        ],
        organization_id=school,
        awarded_rate=Decimal("90.500"),
    )
    # 기초금액과 예정가격이 다른 단위인 회차는 기초금액 축 값을 만들지 않는다(EAT-365).
    incomparable = _round(
        pipeline_services,
        winner,
        [(winner, Decimal("90.500"), None)],
        organization_id=school,
        awarded_rate=Decimal("90.500"),
        planned_amount=Decimal("5000.00"),
    )

    rows = _rows(
        pipeline_services,
        _build(pipeline_services),
        [winner.supplier_party_id, garbled.supplier_party_id],
    )

    assert rows[(garbled.supplier_party_id, attempt)][2] == "above-floor"
    assert rows[(garbled.supplier_party_id, attempt)][5] is None
    assert rows[(winner.supplier_party_id, incomparable)][2] == "awarded"
    assert rows[(winner.supplier_party_id, incomparable)][5:8] == (None, None, None)
