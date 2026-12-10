"""모듈 책임: 학습 맞춤 학습 명령(`learned-pick-train`)이 workflow에 남기는 machine result의 모양을 둔다.

CLI 입구가 결과 모양을 검사하려고 이 모듈을 읽는다. torch·numpy를 읽는 학습 모듈과 나눠 둔 이유는 다른 명령의 시작에 그 적재를
얹지 않기 위해서다. 연구 대조(검증 비율·고른 걸음)와 메모리 한도는 이 문서의 숫자로 잰다.
"""

from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal


@dataclass(frozen=True, slots=True)
class CheckpointRecord:
    step: int
    loss: float
    # λ 후보마다 검증 달 실제 자리 합 ÷ B0 합이다.
    ratios: tuple[tuple[float, float], ...]


@dataclass(frozen=True, slots=True)
class LearnedPickTrainResult:
    status: Literal["active", "skipped"]
    reason: str | None
    award_month: str
    build_id: int | None = None
    model_sha256: str | None = None
    validation_ratio: Decimal | None = None
    mix: float | None = None
    # B0를 넘는 걸음이 없으면 None이다(λ=0, 값은 B0와 같다).
    chosen_step: int | None = None
    train_unit_count: int = 0
    validation_unit_count: int = 0
    past_round_count: int = 0
    past_bid_count: int = 0
    pair_count: int = 0
    history: tuple[CheckpointRecord, ...] = ()
    read_seconds: float = 0.0
    store_seconds: float = 0.0
    train_seconds: float = 0.0
    # 프로세스 최대 상주 메모리(MiB)다. 리눅스에서만 잰다. limit을 정하는 실측값이다.
    peak_memory_mib: int | None = None

    def to_document(self) -> dict[str, object]:
        return {
            "status": self.status,
            "reason": self.reason or "",
            "award_month": self.award_month,
            "build_id": self.build_id if self.build_id is not None else "",
            "model_sha256": self.model_sha256 or "",
            "validation_ratio": ""
            if self.validation_ratio is None
            else f"{self.validation_ratio:.10f}",
            "lambda": "" if self.mix is None else self.mix,
            "chosen_step": self.chosen_step if self.chosen_step is not None else "",
            "train_unit_count": self.train_unit_count,
            "validation_unit_count": self.validation_unit_count,
            "past_round_count": self.past_round_count,
            "past_bid_count": self.past_bid_count,
            "pair_count": self.pair_count,
            "history": [
                {
                    "step": c.step,
                    "loss": round(c.loss, 6),
                    "ratios": {str(lam): round(r, 6) for lam, r in c.ratios},
                }
                for c in self.history
            ],
            "read_seconds": round(self.read_seconds, 1),
            "store_seconds": round(self.store_seconds, 1),
            "train_seconds": round(self.train_seconds, 1),
            "peak_memory_mib": ""
            if self.peak_memory_mib is None
            else self.peak_memory_mib,
        }
