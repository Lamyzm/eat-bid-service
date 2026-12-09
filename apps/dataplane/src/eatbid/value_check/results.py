"""모듈 책임: 확인 대상 재생 명령이 workflow에 남기는 machine result의 모양을 둔다.

CLI 입구가 결과 모양을 읽으므로 numpy를 쓰는 계산 모듈과 나눠 둔다 — 다른 명령의 시작에 numpy 적재를 얹지 않으려는 것이다.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal


@dataclass(frozen=True, slots=True)
class ValueCheckReplayResult:
    status: Literal["active", "skipped"]
    # skipped의 까닭이다: no-pending(할 일 없음), no-publication(발행 없음).
    reason: str | None
    build_id: int | None
    value_check_target_id: int | None
    supplier_party_id: int | None
    from_month: str | None
    to_month: str | None
    row_count: int
    kept_targets: int
    dropped_targets: int
    # 아직 성적이 없는 대기 줄 수다(이번 회차가 집은 줄 포함). 운영 기대가 대기 줄이 오래 남는지를 본다.
    waiting_targets: int
    read_seconds: float
    compute_seconds: float

    def to_document(self) -> dict[str, object]:
        def blank(value: object) -> object:
            return "" if value is None else value

        return {
            "status": self.status,
            "reason": self.reason or "",
            "build_id": blank(self.build_id),
            "value_check_target_id": blank(self.value_check_target_id),
            "supplier_party_id": blank(self.supplier_party_id),
            "from_month": self.from_month or "",
            "to_month": self.to_month or "",
            "row_count": self.row_count,
            "kept_targets": self.kept_targets,
            "dropped_targets": self.dropped_targets,
            "waiting_targets": self.waiting_targets,
            "read_seconds": round(self.read_seconds, 1),
            "compute_seconds": round(self.compute_seconds, 1),
        }


@dataclass(frozen=True, slots=True)
class ArchivedMonth:
    award_month: str
    build_id: int
    model_sha256: str
    # 이번에 새로 보관했으면 False, 같은 바이트가 이미 있었으면 True다.
    reused: bool


@dataclass(frozen=True, slots=True)
class ModelArchiveResult:
    status: str
    months: tuple[ArchivedMonth, ...]

    def to_document(self) -> dict[str, object]:
        return {
            "status": self.status,
            "months": [
                {
                    "award_month": month.award_month,
                    "build_id": month.build_id,
                    "model_sha256": month.model_sha256,
                    "reused": month.reused,
                }
                for month in self.months
            ],
        }
