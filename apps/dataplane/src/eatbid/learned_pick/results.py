"""모듈 책임: 학습 맞춤 두 명령(값 계산·모형 올리기)이 workflow에 남기는 machine result의 모양을 둔다.

CLI 입구가 결과 모양을 검사하려고 이 모듈을 읽는다. numpy를 쓰는 계산 모듈과 나눠 둔 이유는 다른 모든 명령의 시작에 numpy 적재를
얹지 않기 위해서다.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal


@dataclass(frozen=True, slots=True)
class LearnedPickValuesResult:
    status: Literal["active", "skipped"]
    reason: str | None
    build_id: int | None
    model_build_id: int | None
    award_month: str | None
    # 값 줄 수다. 그 가운데 `carried_count`줄은 앞 build에서 옮겨 적었고 나머지만 이번에 계산했다.
    row_count: int
    carried_count: int
    enabled_firms: int
    firms_below_memory_minimum: tuple[int, ...]
    target_count: int
    # 읽은 지난 공고·투찰 수다. 기록만 하고 멈춤 조건으로 쓰지 않는다(ADR 0076 결정 4).
    past_round_count: int
    past_bid_count: int
    # 이번에 계산한 줄만 본다.
    narrow_margin_count: int
    smallest_margin: float | None
    read_seconds: float
    compute_seconds: float

    def to_document(self) -> dict[str, object]:
        return {
            "status": self.status,
            "reason": self.reason or "",
            "build_id": self.build_id if self.build_id is not None else "",
            "model_build_id": self.model_build_id
            if self.model_build_id is not None
            else "",
            "award_month": self.award_month or "",
            "row_count": self.row_count,
            "carried_count": self.carried_count,
            "enabled_firms": self.enabled_firms,
            "firms_below_memory_minimum": list(self.firms_below_memory_minimum),
            "target_count": self.target_count,
            "past_round_count": self.past_round_count,
            "past_bid_count": self.past_bid_count,
            "narrow_margin_count": self.narrow_margin_count,
            "smallest_margin": ""
            if self.smallest_margin is None
            else f"{self.smallest_margin:.3e}",
            "read_seconds": round(self.read_seconds, 1),
            "compute_seconds": round(self.compute_seconds, 1),
        }


@dataclass(frozen=True, slots=True)
class ModelImportResult:
    status: Literal["active"]
    build_id: int
    award_month: str
    model_sha256: str
    reused: bool

    def to_document(self) -> dict[str, object]:
        return {
            "status": self.status,
            "build_id": self.build_id,
            "award_month": self.award_month,
            "model_sha256": self.model_sha256,
            "reused": self.reused,
        }
