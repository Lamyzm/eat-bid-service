"""모듈 책임: mart 빌드 한 번의 입력 계획과 machine result 모양을 둔다.

계획은 `mart.build` 원장 한 행이 되는 값들이고 결과는 workflow가 파일로 읽는 값들이다.
계산 규칙 자체는 mart별 빌더가, 상태 전환은 repository가 소유한다.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from datetime import datetime
from typing import Literal, get_args
from uuid import UUID

from eatbid.source.eat.code_schemes import AUCTION_LOCATION_SIGUNGU, ELIGIBILITY_AREA

# 이름은 `packages/db`의 `martNames`·`mart_build_name_allowed`와 같은 글이어야 한다. 학습 맞춤·재생 성적처럼 자기 저장소가
# build를 여닫는 mart는 여기 들지 않는다. 다섯 등록 자리(`martNames`, 이름 CHECK, 이것, `RETENTION`, `MART_TABLES`)가
# 맞물리는지는 `tests/unit/test_mart_registration.py`가 본다.
MartName = Literal[
    "org_round_summary",
    "win_rate_distribution_monthly",
    "open_auction_snapshot",
    "eligibility_round",
    "firm_round_entry",
]

MART_NAMES: tuple[MartName, ...] = get_args(MartName)

MartBuildStatus = Literal["building", "verified", "active", "superseded", "failed"]

# 지역 축의 기본 코드 체계다. 행정안전부 코드를 적재한 뒤에는 새 calc_version의 새 build가
# 다른 namespace로 만들어지며, 그 사실은 `mart.build.region_scheme`이 기록한다(AGENTS 6, ADR 0034).
# namespace 문자열의 권위는 code scheme 표 하나뿐이라 여기서 다시 적지 않는다.
DEFAULT_REGION_SCHEME = AUCTION_LOCATION_SIGUNGU.namespace

# 지역 축이 명령 인자가 아니라 mart 자체로 정해지는 mart다. 참가제한지역 mart는 그 체계로 셀 때만 뜻이 있고, 예약이 넘기는
# `--region-scheme`(공고지역)를 받으면 한 build에 다른 체계를 선언하게 된다(AGENTS 6, ADR 0121 결정 1).
FIXED_REGION_SCHEMES: Mapping[MartName, str] = {
    "eligibility_round": ELIGIBILITY_AREA.namespace,
    # 12달 합계의 지역은 공고의 참가제한지역에서 나온 자리 지역이다(ADR 0157 결정 2).
    "firm_round_entry": ELIGIBILITY_AREA.namespace,
}


def region_scheme_for(mart_name: MartName, requested: str | None) -> str | None:
    """build 계획에 적을 지역 체계다. mart가 체계를 고정하면 그것을, 아니면 명령이 고른 체계를 쓴다."""
    return FIXED_REGION_SCHEMES.get(mart_name, requested)


@dataclass(frozen=True, slots=True)
class MartBuildPlan:
    """빌드 하나의 봉인된 입력이다. 같은 계획으로 두 번 부르면 같은 build 하나가 된다."""

    mart_name: MartName
    source_release_id: UUID
    publication_id: UUID | None
    calc_version: str
    builder_version: str
    # 목록 관측을 다시 읽는 mart가 검토된 파서 계약을 고를 때 쓴다. 여기서 version을 고정하면
    # 새 계약으로 수집한 관측을 옛 필수 column으로 검증하게 되고 그 어긋남은 한참 뒤에 드러난다.
    parser_version: str
    region_scheme: str | None
    as_of: datetime
    started_at: datetime
    computed_at: datetime


@dataclass(frozen=True, slots=True)
class MartBuildResult:
    mart_name: MartName
    build_id: int
    row_count: int
    status: MartBuildStatus


@dataclass(frozen=True, slots=True)
class OpenedMartBuild:
    """멱등 키로 연 build의 현재 상태다.

    `building`이면 행을 다시 쌓아야 하고, `verified`면 이미 셌으므로 활성화만 남았으며,
    `active`면 같은 입력의 결과가 이미 공개 중이라 아무 것도 하지 않는다.
    """

    build_id: int
    status: MartBuildStatus
    row_count: int | None
