"""업체 회차 mart 시험 둘(공고×업체 줄, 12달 합계)이 함께 쓰는 회차와 명단 심기 helper."""

from __future__ import annotations

from collections.abc import Sequence
from datetime import UTC, datetime
from decimal import Decimal

from .conftest import PipelineServices
from .mart_seed import SeededEvidence, seed_round
from .mart_support import fetch_all

OPENED = datetime(2026, 5, 12, 1, 0, tzinfo=UTC)


def latest_revision(services: PipelineServices, attempt_id: int) -> int:
    ((revision_id,),) = fetch_all(
        services,
        "select max(auction_revision_id) from core.auction_revision where auction_attempt_id = %s",
        (attempt_id,),
    )
    return int(revision_id)


def seed_roster(
    services: PipelineServices,
    attempt_id: int,
    bids: list[tuple[SeededEvidence, Decimal, str | None]],
    *,
    opened_at: datetime,
    effective_amount: Decimal | None = None,
) -> None:
    """최신 개정본에 명단 줄을 순서대로 심는다. 첫 줄이 순번 0 — `seed_round`의 낙찰 결정이 가리키는 줄이다."""
    revision_id = latest_revision(services, attempt_id)
    with services.connection.cursor() as cursor:
        for ordinal, (supplier, bid_rate, label) in enumerate(bids):
            cursor.execute(
                """
                insert into core.bid_submission
                  (auction_revision_id, auction_attempt_id, opened_at, roster_ordinal,
                   source_supplier_account_id, supplier_party_id, amount, currency, bid_rate,
                   source_status_code_value_id, observation_id, supplier_label, effective_amount)
                values (%s, %s, %s, %s, %s, %s, 1000000, 'KRW', %s, %s, %s, %s, %s)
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
                    effective_amount,
                ),
            )
    services.connection.commit()


def seed_firm_round(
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
    eligibility_area_code_value_ids: Sequence[int] = (),
    item_label: str | None = None,
    effective_amount: Decimal | None = None,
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
        eligibility_area_code_value_ids=eligibility_area_code_value_ids,
        item_label=item_label,
    )
    if bids:
        seed_roster(
            services,
            attempt_id,
            bids,
            opened_at=opened_at,
            effective_amount=effective_amount,
        )
    return attempt_id
