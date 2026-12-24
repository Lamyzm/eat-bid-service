"""모듈 책임: 공고 한 건의 core 투영 값과 발행 결과 누계, 그리고 발행물을 봉인하는 canonical
투영 지문의 계산을 소유한다.

지문이 여기 있는 이유는 그 정의가 투영 값의 어떤 필드를 쓰는지와 한 몸이기 때문이다. 명단 grain의
투영 값은 `projection_models.py`가 따로 갖는다.
"""

from __future__ import annotations

import hashlib
import json
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal
from uuid import UUID


@dataclass(frozen=True, slots=True)
class ProjectionFingerprintItem:
    source_system: str
    external_bid_id: str
    raw_content_sha256: str
    parser_version: str
    normalized_payload_sha256: str


@dataclass(frozen=True, slots=True)
class ExternalCodeRef:
    namespace: str
    code: str
    role: str
    # 코드 옆에서 관측된 소스 라벨이다. 정체성이 아니라 `core.code_label_observation`으로 가는 증거이며
    # (AGENTS 2), 기본값 None은 "이 계약·version은 라벨을 관측하지 않았다"다. v1과 라벨 이전 v2 발행물은
    # 이 값을 절대 갖지 않으므로 기본값이 곧 그 사실이다.
    label: str | None = None


@dataclass(frozen=True, slots=True)
class AuctionProjection:
    normalized_record_id: int
    observation_id: int
    source_system: str
    endpoint: str
    parser_version: str
    raw_content_sha256: str
    normalized_payload_sha256: str
    external_bid_id: str
    display_bid_no: str | None
    organization_code: str
    organization_label: str
    code_refs: tuple[ExternalCodeRef, ...]
    source_status: str
    title: str
    announced_at: datetime | None
    deadline_at: datetime | None
    opened_at: datetime | None
    base_amount: Decimal | None
    planned_amount: Decimal | None
    # 소스가 표시한 하한율 관측이다. 기본값을 두지 않는 이유는 `terms`가 없는 v1 경로가 그 사실을
    # `None`으로 명시하게 만들기 위해서다. 기본값이 있으면 계약이 늘어난 날 조용히 비어 버린다.
    floor_rate: Decimal | None
    currency: str
    # 품목 분류 관측 라벨이다. v1·v2 계약 모두 `classification`을 갖는다. 품목 code scheme이 없어 라벨
    # 그대로 둔다(EAT-44 판정 §4.2). 기본값이 없는 이유는 floor_rate와 같다.
    source_category_label: str | None


@dataclass(frozen=True, slots=True)
class ProjectResult:
    publication_id: UUID
    members_projected: int
    auction_attempts_inserted: int
    auction_revisions_inserted: int
    organizations_inserted: int
    code_values_inserted: int
    code_labels_inserted: int
    relationships_inserted: int
    canonical_fingerprint: str
    # 아래 다섯은 `auction.v2` 발행에서만 0이 아니다. v1 record에는 명단 블록이 없으므로 기본값 0은
    # "명단이 비었다"가 아니라 "이 계약에는 명단이라는 사실이 없다"는 뜻이다.
    supplier_parties_inserted: int = 0
    supplier_accounts_inserted: int = 0
    bid_submissions_inserted: int = 0
    award_decisions_inserted: int = 0
    attempt_links_inserted: int = 0
    reserve_price_draws_inserted: int = 0


def canonical_projection_fingerprint(
    items: Iterable[ProjectionFingerprintItem],
) -> str:
    members = sorted(
        (
            item.source_system,
            item.external_bid_id,
            item.raw_content_sha256,
            item.parser_version,
            item.normalized_payload_sha256,
        )
        for item in items
    )
    canonical = json.dumps(
        members,
        ensure_ascii=False,
        sort_keys=True,
        separators=(",", ":"),
    ).encode("utf-8")
    return hashlib.sha256(canonical).hexdigest()


def sealed_publication_fingerprint(
    member_fingerprint: str,
    exclusions: Iterable[tuple[int, str, str]],
) -> str:
    """구성원 지문에 발행 제외 원장 `(observation_id, stage, reason_code)`를 봉인한 발행 지문이다(ADR 0061).

    제외가 없으면 구성원 지문을 그대로 돌려준다. 이미 발행된 publication은 모두 제외가 0이라 그 지문을 다시
    계산해도 같아야 하기 때문이다. 제외가 있으면 원장도 발행이 공개한 사실의 일부다 — 무엇을 뺐는지가 바뀌면
    같은 구성원이어도 다른 발행이므로 재검증이 그것을 잡아야 한다. 관측 id는 발행 밖에서 뜻이 없지만
    원장이 가리키는 것이 바로 그 관측이라 그대로 싣는다.
    """
    sealed = sorted(exclusions)
    if not sealed:
        return member_fingerprint
    canonical = json.dumps(
        {"excluded": sealed, "members": member_fingerprint},
        ensure_ascii=False,
        sort_keys=True,
        separators=(",", ":"),
    ).encode("utf-8")
    return hashlib.sha256(canonical).hexdigest()
