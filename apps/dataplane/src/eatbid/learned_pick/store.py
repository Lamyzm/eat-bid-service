"""모듈 책임: 학습 맞춤 모형 build와 값 build(대상 업체마다의 결과 포함)를 `mart.build` 원장의 멱등 개시·채움·재검증·원자 활성화·실패 내구화로 쓴다.

일반 mart 저장소(`mart/postgres_repository.py`)를 쓰지 않는 이유는 두 가지다. 그 저장소의 채움은 build마다 수집 보유율·제외 부속 표를
함께 쓰는데 이 둘은 (지역, 달) 모집단의 사실이라 학습 맞춤 값에 뜻이 없고, 그 mart 이름 목록은 과거 기록 예약이 "다시 만들 mart"로
그대로 읽어 학습 맞춤을 SQL 빌더로 만들려 들기 때문이다. 상태 전이와 트랜잭션 경계 규칙은 같다(ADR 0034·0059).

모형 build는 물릴 때 `retain_until`을 비워 둔다. 회수가 시한이 있는 build만 고르므로 모형은 회수되지 않는다 — 다시 학습해도 같은
바이트가 나오지 않으므로 지우면 화면 장부의 판이 가리키는 모형이 사라진다(ADR 0076 결정 2). 값 build는 다른 mart처럼 시한을 둔다.
"""

from __future__ import annotations

from collections.abc import Callable, Sequence
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from decimal import Decimal
from typing import Any, Literal
from uuid import UUID

from eatbid.mart.models import OpenedMartBuild
from eatbid.mart.repository import MartBuildContractError, MartTransactionScopeError
from eatbid.transaction_scope import require_idle, rollback_leftover

LearnedPickMart = Literal["learned_pick_model", "learned_pick_value"]

# 물린 값 build를 얼마나 남기는가. 하루 두 번 만들고 서버는 활성 build만 읽는다. 전환 직전에 활성 build를 읽은 요청이 행을 다 읽을
# 시간이면 되지만 다른 mart의 기본값과 같게 둔다.
VALUE_RETENTION = timedelta(days=1)

_FIND_BUILD_SQL = """
select build_id, status, row_count
  from mart.build
 where mart_name = %(mart_name)s
   and calc_version = %(calc_version)s
   and source_release_id = %(source_release_id)s
   and publication_id is not distinct from %(publication_id)s
 for update
"""

_INSERT_BUILD_SQL = """
insert into mart.build
  (mart_name, source_release_id, publication_id, calc_version, builder_version,
   region_scheme, status, as_of, started_at)
values (%(mart_name)s, %(source_release_id)s, %(publication_id)s, %(calc_version)s,
        %(builder_version)s, null, 'building', %(as_of)s, %(started_at)s)
returning build_id
"""

_INSERT_MODEL_SQL = """
insert into mart.learned_pick_model
  (build_id, award_month_kst, weights, weights_format, model_sha256, trained_by,
   research_freeze_sha256, research_code_hash, train_from_month_kst, train_to_month_kst,
   validation_month_kst, validation_b0_ratio, lambda_value, chosen_step, train_unit_count,
   past_round_count, memory_window_months, memory_minimum_rounds, torch_version, torch_seed, numpy_seed)
values (%(build_id)s, %(award_month_kst)s, %(weights)s, %(weights_format)s, %(model_sha256)s, %(trained_by)s,
        %(research_freeze_sha256)s, %(research_code_hash)s, %(train_from_month_kst)s, %(train_to_month_kst)s,
        %(validation_month_kst)s, %(validation_b0_ratio)s, %(lambda_value)s, %(chosen_step)s, %(train_unit_count)s,
        %(past_round_count)s, %(memory_window_months)s, %(memory_minimum_rounds)s, %(torch_version)s,
        %(torch_seed)s, %(numpy_seed)s)
"""

_INSERT_VALUE_SQL = """
insert into mart.learned_pick_value
  (build_id, supplier_party_id, auction_attempt_id, auction_revision_id,
   multiple_ten_thousandths, expected_position_wins, memory_round_count, model_build_id, ticket_multiples,
   computed_in_build_id)
values (%s, %s, %s, %s, %s, %s, %s, %s, %s::smallint[], %s)
"""

_INSERT_VALUE_FIRM_SQL = """
insert into mart.learned_pick_value_firm (build_id, supplier_party_id, outcome)
values (%s, %s, %s)
"""

# 지금 활성 값 build와 그 build가 받은 대상 업체 집합이다. 같은 발행·같은 모형·같은 대상이면 다시 만들지 않는다.
_ACTIVE_VALUE_BUILD_SQL = """
select b.build_id, b.calc_version, b.source_release_id, b.publication_id,
       coalesce(array_agg(f.supplier_party_id order by f.supplier_party_id)
                  filter (where f.supplier_party_id is not null), '{}'),
       coalesce(array_agg(f.supplier_party_id order by f.supplier_party_id)
                  filter (where f.outcome = 'computed'), '{}')
  from mart.build b
  left join mart.learned_pick_value_firm f on f.build_id = b.build_id
 where b.mart_name = 'learned_pick_value' and b.status = 'active'
 group by b.build_id
"""

_FILL_CLOCK_SQL = "select clock_timestamp()"

_RECORD_FILL_SQL = """
update mart.build
   set fill_started_at = %s, fill_finished_at = clock_timestamp()
 where build_id = %s and status = 'building'
"""


@dataclass(frozen=True, slots=True)
class LearnedPickBuildPlan:
    """build 하나의 멱등 키와 계보다. 같은 계획으로 두 번 부르면 같은 build 하나가 된다."""

    mart_name: LearnedPickMart
    source_release_id: UUID
    publication_id: UUID | None
    calc_version: str
    builder_version: str
    as_of: datetime
    started_at: datetime
    computed_at: datetime


@dataclass(frozen=True, slots=True)
class LearnedPickModelRow:
    """`mart.learned_pick_model` 한 줄이다. 열의 뜻은 #254 계약이 소유한다."""

    award_month_kst: date
    weights: bytes
    weights_format: str
    model_sha256: str
    trained_by: Literal["operational", "research-freeze"]
    research_freeze_sha256: str | None
    research_code_hash: str | None
    train_from_month_kst: date
    train_to_month_kst: date
    validation_month_kst: date
    validation_b0_ratio: Decimal
    lambda_value: Decimal
    chosen_step: int
    train_unit_count: int
    past_round_count: int
    memory_window_months: int
    memory_minimum_rounds: int
    torch_version: str | None
    torch_seed: int
    numpy_seed: int


@dataclass(frozen=True, slots=True)
class ActiveValueBuild:
    """지금 공개 중인 값 build다. `target_firms`는 그 build가 계산 대상으로 받은 업체 전부(값을 만든 업체와 건너뛴 업체)이고
    `computed_firms`는 그 가운데 값을 만든 업체다."""

    build_id: int
    calc_version: str
    source_release_id: UUID
    publication_id: UUID | None
    target_firms: tuple[int, ...]
    computed_firms: tuple[int, ...]


LearnedPickValueFirmOutcome = Literal["computed", "below-memory-minimum"]


@dataclass(frozen=True, slots=True)
class LearnedPickValueFirmRow:
    """값 build 하나가 대상 업체 하나에 낸 결과다. 열의 뜻은 `mart.learned_pick_value_firm` 스키마가 소유한다."""

    supplier_party_id: int
    outcome: LearnedPickValueFirmOutcome


@dataclass(frozen=True, slots=True)
class LearnedPickValueRow:
    supplier_party_id: int
    auction_attempt_id: int
    auction_revision_id: int
    multiple_ten_thousandths: int
    expected_position_wins: Decimal
    memory_round_count: int
    model_build_id: int
    # 값 목록이다. 첫 값은 `multiple_ten_thousandths`이고 순서가 뜻이다(ADR 0148 결정 2).
    ticket_multiples: tuple[int, ...]
    # 이 줄을 실제로 계산한 값 build다. 옮겨 적은 줄은 지금 채우는 build가 아니라 앞서 계산한 build를 가리킨다.
    computed_in_build_id: int


class PsycopgLearnedPickStore:
    """트랜잭션 소유권은 일반 mart 저장소와 같다(ADR 0059): 메서드마다 연결이 비어 있는지 먼저 보고 `transaction()` 블록 안에서만
    커서를 연다. 실패 기록만 별도 연결이다 — 채움 트랜잭션이 되감기면 실패 사실까지 함께 사라지기 때문이다."""

    def __init__(self, connection: Any, connect: Callable[[], Any]) -> None:
        self._connection = connection
        self._connect = connect

    def _require_idle(self, operation: str) -> None:
        require_idle(
            self._connection,
            message=f"learned pick {operation} requires an idle repository connection",
            error_type=MartTransactionScopeError,
        )

    def open_build(self, plan: LearnedPickBuildPlan) -> OpenedMartBuild:
        key = {
            "mart_name": plan.mart_name,
            "calc_version": plan.calc_version,
            "source_release_id": plan.source_release_id,
            "publication_id": plan.publication_id,
        }
        self._require_idle("build open")
        with self._connection.transaction(), self._connection.cursor() as cursor:
            cursor.execute(_FIND_BUILD_SQL, key)
            existing = cursor.fetchone()
            if existing is not None:
                opened = self._reopen(cursor, plan, existing)
                if opened is not None:
                    return opened
            cursor.execute(
                _INSERT_BUILD_SQL,
                {
                    **key,
                    "builder_version": plan.builder_version,
                    "as_of": plan.as_of,
                    "started_at": plan.started_at,
                },
            )
            created = cursor.fetchone()
            if created is None:
                raise MartBuildContractError(
                    "learned pick build insertion returned no identity"
                )
        return OpenedMartBuild(
            build_id=int(created[0]), status="building", row_count=None
        )

    def _reopen(
        self, cursor: Any, plan: LearnedPickBuildPlan, existing: tuple[Any, ...]
    ) -> OpenedMartBuild | None:
        build_id, status, row_count = int(existing[0]), str(existing[1]), existing[2]
        if status in {"active", "verified"}:
            return OpenedMartBuild(
                build_id=build_id,
                status="active" if status == "active" else "verified",
                row_count=None if row_count is None else int(row_count),
            )
        if status == "superseded":
            # 이미 발표됐다가 더 새 build로 물린 입력이다. 되살리면 화면이 과거로 돌아간다.
            raise MartBuildContractError(
                f"superseded learned pick build cannot be rebuilt [mart={plan.mart_name}]"
            )
        self._delete_rows(cursor, plan.mart_name, build_id)
        if status == "building":
            return OpenedMartBuild(build_id=build_id, status="building", row_count=None)
        # 실패한 build는 `failed → building` 전이가 없으므로 지우고 새로 연다.
        cursor.execute("delete from mart.build where build_id = %s", (build_id,))
        return None

    @staticmethod
    def _delete_rows(cursor: Any, mart_name: LearnedPickMart, build_id: int) -> None:
        # 쓰기 지도 검사가 표 이름을 리터럴로 읽으므로 두 문장을 그대로 적는다.
        if mart_name == "learned_pick_model":
            cursor.execute(
                "delete from mart.learned_pick_model where build_id = %s", (build_id,)
            )
        else:
            cursor.execute(
                "delete from mart.learned_pick_value where build_id = %s", (build_id,)
            )
            cursor.execute(
                "delete from mart.learned_pick_value_firm where build_id = %s",
                (build_id,),
            )

    def fill_model(self, build_id: int, row: LearnedPickModelRow) -> int:
        self._require_idle("model fill")
        with self._connection.transaction(), self._connection.cursor() as cursor:
            started = _fill_clock(cursor)
            cursor.execute(
                _INSERT_MODEL_SQL, {"build_id": build_id, **_model_params(row)}
            )
            _record_fill(cursor, build_id, started)
        return 1

    def read_active_value_build(self) -> ActiveValueBuild | None:
        """활성 값 build 하나를 읽는다. 없으면 None이다. 활성 유일성은 `mart_build_active_key`가 지킨다."""
        self._require_idle("active value build read")
        with self._connection.transaction(), self._connection.cursor() as cursor:
            cursor.execute("set transaction read only")
            cursor.execute(_ACTIVE_VALUE_BUILD_SQL)
            rows = cursor.fetchall()
        if len(rows) > 1:
            raise MartBuildContractError(
                "learned pick value has more than one active build"
            )
        if not rows:
            return None
        build_id, calc_version, release_id, publication_id, firms, computed = rows[0]
        return ActiveValueBuild(
            build_id=int(build_id),
            calc_version=str(calc_version),
            source_release_id=release_id,
            publication_id=publication_id,
            target_firms=tuple(int(firm) for firm in firms),
            computed_firms=tuple(int(firm) for firm in computed),
        )

    def fill_values(
        self,
        build_id: int,
        rows: Sequence[LearnedPickValueRow],
        firms: Sequence[LearnedPickValueFirmRow],
    ) -> int:
        """값 줄과 대상 업체마다의 결과를 한 트랜잭션에 넣는다. 도중에 무너지면 그 build의 줄이 함께 되감긴다.

        두 표를 한 트랜잭션에 두는 이유는 값 줄만 있고 결과 줄이 없는 build가 활성으로 올라가면 운영 화면이 값을 만든 업체를 "대상이
        아니었다"로 읽기 때문이다.
        """
        self._require_idle("value fill")
        with self._connection.transaction(), self._connection.cursor() as cursor:
            started = _fill_clock(cursor)
            cursor.executemany(
                _INSERT_VALUE_FIRM_SQL,
                [(build_id, firm.supplier_party_id, firm.outcome) for firm in firms],
            )
            cursor.executemany(
                _INSERT_VALUE_SQL,
                [
                    (
                        build_id,
                        row.supplier_party_id,
                        row.auction_attempt_id,
                        row.auction_revision_id,
                        row.multiple_ten_thousandths,
                        row.expected_position_wins,
                        row.memory_round_count,
                        row.model_build_id,
                        list(row.ticket_multiples),
                        row.computed_in_build_id,
                    )
                    for row in rows
                ],
            )
            _record_fill(cursor, build_id, started)
        return len(rows)

    def verify_build(
        self,
        plan: LearnedPickBuildPlan,
        build_id: int,
        row_count: int,
        firm_count: int | None = None,
    ) -> None:
        """넣었다고 센 수가 아니라 저장된 줄을 다시 센다. 부분 적재가 검증됨으로 통과하지 않게 한다(ADR 0010)."""
        self._require_idle("build verification")
        with self._connection.transaction(), self._connection.cursor() as cursor:
            if plan.mart_name == "learned_pick_model":
                cursor.execute(
                    "select count(*) from mart.learned_pick_model where build_id = %s",
                    (build_id,),
                )
            else:
                cursor.execute(
                    "select count(*) from mart.learned_pick_value where build_id = %s",
                    (build_id,),
                )
            stored = cursor.fetchone()
            if stored is None or int(stored[0]) != row_count:
                raise MartBuildContractError(
                    f"learned pick build row count differs from stored rows [build_id={build_id}]"
                )
            if firm_count is not None:
                cursor.execute(
                    "select count(*) from mart.learned_pick_value_firm where build_id = %s",
                    (build_id,),
                )
                stored_firms = cursor.fetchone()
                if stored_firms is None or int(stored_firms[0]) != firm_count:
                    raise MartBuildContractError(
                        f"learned pick build firm count differs from stored firms [build_id={build_id}]"
                    )
            cursor.execute(
                """
                update mart.build
                   set status = 'verified', computed_at = %s, row_count = %s
                 where build_id = %s and status = 'building'
                """,
                (plan.computed_at, row_count, build_id),
            )
            if cursor.rowcount != 1:
                raise MartBuildContractError(
                    f"learned pick build was not building when verified [build_id={build_id}]"
                )

    def activate_build(self, plan: LearnedPickBuildPlan, build_id: int) -> None:
        """이전 활성을 물리고 새 build를 활성으로 올린다. 한 트랜잭션이므로 화면은 둘 중 하나만 본다."""
        self._require_idle("build activation")
        # 모형은 회수 시한을 두지 않는다(모듈 설명). null 시한은 회수 질의의 비교에서 빠진다.
        retain_until = (
            None
            if plan.mart_name == "learned_pick_model"
            else plan.computed_at + VALUE_RETENTION
        )
        with self._connection.transaction(), self._connection.cursor() as cursor:
            cursor.execute(
                """
                update mart.build
                   set status = 'superseded', superseded_at = %s, retain_until = %s
                 where mart_name = %s and status = 'active'
                """,
                (plan.computed_at, retain_until, plan.mart_name),
            )
            cursor.execute(
                """
                update mart.build set status = 'active', activated_at = %s
                 where build_id = %s and status = 'verified'
                """,
                (plan.computed_at, build_id),
            )
            if cursor.rowcount != 1:
                raise MartBuildContractError(
                    f"learned pick build was not verified when activated [build_id={build_id}]"
                )

    def fail_build(self, build_id: int, failure_category: str) -> None:
        # 원 연결에 남은 트랜잭션이 이 build 행을 잠그고 있으면 별도 연결이 그 잠금을 끝없이 기다린다. 먼저 되감는다.
        rollback_leftover(self._connection)
        connection = self._connect()
        try:
            with connection.transaction(), connection.cursor() as cursor:
                cursor.execute(
                    """
                    update mart.build
                       set status = 'failed', failure_category = %s
                     where build_id = %s and status = 'building'
                    """,
                    (failure_category, build_id),
                )
        finally:
            connection.close()


def _fill_clock(cursor: Any) -> Any:
    cursor.execute(_FILL_CLOCK_SQL)
    row = cursor.fetchone()
    if row is None:
        raise MartBuildContractError("database clock returned no row")
    return row[0]


def _record_fill(cursor: Any, build_id: int, fill_started_at: Any) -> None:
    cursor.execute(_RECORD_FILL_SQL, (fill_started_at, build_id))
    if cursor.rowcount != 1:
        raise MartBuildContractError(
            f"learned pick build was not building while filling [build_id={build_id}]"
        )


def _model_params(row: LearnedPickModelRow) -> dict[str, object]:
    return {
        "award_month_kst": row.award_month_kst,
        "weights": row.weights,
        "weights_format": row.weights_format,
        "model_sha256": row.model_sha256,
        "trained_by": row.trained_by,
        "research_freeze_sha256": row.research_freeze_sha256,
        "research_code_hash": row.research_code_hash,
        "train_from_month_kst": row.train_from_month_kst,
        "train_to_month_kst": row.train_to_month_kst,
        "validation_month_kst": row.validation_month_kst,
        "validation_b0_ratio": row.validation_b0_ratio,
        "lambda_value": row.lambda_value,
        "chosen_step": row.chosen_step,
        "train_unit_count": row.train_unit_count,
        "past_round_count": row.past_round_count,
        "memory_window_months": row.memory_window_months,
        "memory_minimum_rounds": row.memory_minimum_rounds,
        "torch_version": row.torch_version,
        "torch_seed": row.torch_seed,
        "numpy_seed": row.numpy_seed,
    }
