"""모듈 책임: 봉인된 release의 목록 관측을 R2에서 다시 읽어 열린 공고 스냅샷이 싣는 줄 값으로 바꾸는 규칙을 소유한다.

적재(`open_auction_snapshot`)와 "앞 스냅샷을 그대로 써도 되는가"(`open_snapshot_reuse`)가 같은 줄 값을 봐야 한다. 두 자리가
따로 옮기면 한쪽에만 더한 열 때문에 바뀐 목록을 그대로라고 판정한다.
"""

from __future__ import annotations

from collections.abc import Iterator
from dataclasses import dataclass
from datetime import datetime, timedelta
from decimal import Decimal
from typing import Any
from uuid import UUID

from eatbid.core.projection_models import instant_datetime, money_decimal
from eatbid.mart.plausibility import IMPLAUSIBLE_OPENING_GAP_DAYS
from eatbid.source.eat.bid_list import parse_bid_list_page
from eatbid.source.eat.models import BidListRow
from eatbid.storage.object_store import RawObjectStore

LIST_ENDPOINT = "bid-list"

_LIST_OBSERVATIONS_SQL = """
select observation.observation_id, observation.fetched_at, blob.object_key
  from ingest.source_release_observation as member
  join ingest.raw_observation as observation
    on observation.observation_id = member.observation_id
  join ingest.raw_blob as blob on blob.content_sha256 = observation.content_sha256
 where member.source_release_id = %(source_release_id)s
   and observation.source = 'eat'
   and observation.endpoint = %(endpoint)s
 order by observation.observation_id
"""


@dataclass(frozen=True, slots=True)
class ListObservation:
    """목록 한 쪽의 관측이다. 원문은 R2에 있고 여기에는 그 열쇠만 있다."""

    observation_id: int
    fetched_at: datetime
    object_key: str


@dataclass(frozen=True, slots=True)
class ListedAuction:
    """목록 한 줄에서 스냅샷이 그대로 싣는 값이다. 두 회차의 목록이 같은가도 이 값으로 견준다."""

    external_bid_id: str
    bid_count: int
    source_last_changed_at: datetime | None
    closes_at: datetime | None
    base_amount: Decimal | None
    source_status_label: str

    @classmethod
    def from_row(cls, row: BidListRow) -> ListedAuction:
        return cls(
            external_bid_id=row.external_bid_id,
            bid_count=row.competitor_count,
            source_last_changed_at=instant_datetime(row.last_changed_at),
            closes_at=instant_datetime(row.deadline_at),
            base_amount=money_decimal(row.base_amount),
            source_status_label=row.status_name,
        )

    def closes_implausibly_late(self, fetched_at: datetime) -> bool:
        """마감이 관측보다 상한(일)을 넘어 먼 줄은 열린 공고가 아니라 원천의 날짜 오류다(2028년 마감 등).

        싣지 않아야 `closes_at > now()`가 그 줄을 영원히 집지 않는다. 관측 자체는 raw에 남는다(EAT-199).
        """
        return self.closes_at is not None and self.closes_at > fetched_at + timedelta(
            days=IMPLAUSIBLE_OPENING_GAP_DAYS
        )


def read_list_observations(
    connection: Any, *, source_release_id: UUID
) -> tuple[ListObservation, ...]:
    """release가 봉인한 목록 관측을 받은 순서로 돌려준다. 트랜잭션은 부르는 쪽이 연다."""
    with connection.cursor() as cursor:
        cursor.execute(
            _LIST_OBSERVATIONS_SQL,
            {"source_release_id": source_release_id, "endpoint": LIST_ENDPOINT},
        )
        return tuple(
            ListObservation(
                observation_id=int(observation_id),
                fetched_at=fetched_at,
                object_key=str(object_key),
            )
            for observation_id, fetched_at, object_key in cursor.fetchall()
        )


def parse_listed_rows(
    store: RawObjectStore, observation: ListObservation, *, parser_version: str
) -> Iterator[tuple[BidListRow, ListedAuction]]:
    """목록 한 쪽을 검토된 파서로 다시 읽어 원 줄과 스냅샷 값을 짝지어 낸다."""
    page = parse_bid_list_page(
        store.read(observation.object_key), parser_version=parser_version
    )
    for row in page.rows:
        yield row, ListedAuction.from_row(row)
