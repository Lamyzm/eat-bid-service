"""모듈 책임: 업체 재생 성적 build를 `mart.build` 원장의 멱등 개시·채움(앞 build 줄 옮기기 + 새 대상 줄)·재검증·원자 활성화·실패 내구화로 쓴다.

달 성적(`mart.value_model_score`)과 공고마다의 재생 값(`mart.value_model_score_round`, ADR 0128)은 같은 채움 트랜잭션에 들어가고 같은
활성화로 함께 공개된다. 화면이 읽는 공고 줄이 달 성적과 다른 build의 것이 되지 않게 하려는 것이다.

학습 맞춤 저장소(`learned_pick/store.py`)를 쓰지 않는 까닭은 표가 다르고 채움이 "앞 활성 build의 다른 대상 줄을 옮기고 한 대상만 새로
넣는다"이기 때문이다(ADR 0090 결정 8). 상태 전이와 트랜잭션 경계 규칙은 같다(ADR 0034·0059).

개시 트랜잭션에서 새로 계산할 대상의 기록 줄(`mart.value_model_score_target`, 걸린 초 0)을 함께 넣는다. 운영 화면이 "계산 중"인 대상을 이
줄로 알아보기 때문이다. 채움이 그 줄의 걸린 초를 고친다.

성적 build는 물려도 회수 시한을 두지 않는다. build는 확인 대상을 넣고 뺄 때만 생겨 드물고, 물린 build의 줄이 "그때 무엇을 보였나"이며,
회수기는 표 하나만 지우므로 계산 기록 줄과 짝이 갈린다.
"""

from __future__ import annotations

from collections.abc import Callable, Sequence
from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal
from typing import Any, Literal
from uuid import UUID

from eatbid.mart.models import OpenedMartBuild
from eatbid.mart.repository import MartBuildContractError, MartTransactionScopeError
from eatbid.transaction_scope import require_idle, rollback_leftover

ScoreOutcome = Literal["computed", "below-memory-minimum", "no-model"]
ModelId = Literal["b0", "k2", "v6"]

# 채움이 쓰는 열 가운데 가장 늦게 생긴 것을 읽어 본다. 배포에서 이 이미지는 마이그레이션보다 먼저 선다.
_REQUIRE_COLUMNS_SQL = (
    "select ticket_multiples from mart.value_model_score_round limit 0"
)

_FIND_BUILD_SQL = """
select build_id, status, row_count
  from mart.build
 where mart_name = 'value_model_score'
   and calc_version = %(calc_version)s
   and source_release_id = %(source_release_id)s
   and publication_id is not distinct from %(publication_id)s
 for update
"""

_INSERT_BUILD_SQL = """
insert into mart.build
  (mart_name, source_release_id, publication_id, calc_version, builder_version,
   region_scheme, status, as_of, started_at)
values ('value_model_score', %(source_release_id)s, %(publication_id)s, %(calc_version)s,
        %(builder_version)s, null, 'building', %(as_of)s, %(started_at)s)
returning build_id
"""

_INSERT_TARGET_SQL = """
insert into mart.value_model_score_target
  (build_id, supplier_party_id, computed_in_build_id, from_month_kst, to_month_kst,
   read_seconds, compute_seconds, source_release_id, publication_id, calc_version, computed_at)
values (%(build_id)s, %(party)s, %(build_id)s, %(from_month)s, %(to_month)s, 0, 0,
        %(source_release_id)s, %(publication_id)s, %(calc_version)s, %(computed_at)s)
"""

_UPDATE_TARGET_SECONDS_SQL = """
update mart.value_model_score_target
   set read_seconds = %(read_seconds)s, compute_seconds = %(compute_seconds)s
 where build_id = %(build_id)s and supplier_party_id = %(party)s
"""

# 앞 활성 build에서 남길 대상의 줄을 계보 열까지 그대로 옮긴다. build 번호만 새 build다.
_COPY_SCORES_SQL = """
insert into mart.value_model_score
  (build_id, supplier_party_id, award_month_kst, model_id, model_version, source, outcome,
   auction_count, expected_wins, replay_wins, expected_amount, replay_amount, actual_expected_wins,
   actual_replay_wins, actual_expected_amount, actual_replay_amount, wins_difference_low, wins_difference_high,
   amount_difference_low, amount_difference_high, computed_in_build_id, source_release_id, publication_id,
   calc_version, computed_at)
select %(build_id)s, supplier_party_id, award_month_kst, model_id, model_version, source, outcome,
       auction_count, expected_wins, replay_wins, expected_amount, replay_amount, actual_expected_wins,
       actual_replay_wins, actual_expected_amount, actual_replay_amount, wins_difference_low, wins_difference_high,
       amount_difference_low, amount_difference_high, computed_in_build_id, source_release_id, publication_id,
       calc_version, computed_at
  from mart.value_model_score
 where build_id = %(previous)s and supplier_party_id = any(%(keep)s)
"""

_COPY_TARGETS_SQL = """
insert into mart.value_model_score_target
  (build_id, supplier_party_id, computed_in_build_id, from_month_kst, to_month_kst,
   read_seconds, compute_seconds, source_release_id, publication_id, calc_version, computed_at)
select %(build_id)s, supplier_party_id, computed_in_build_id, from_month_kst, to_month_kst,
       read_seconds, compute_seconds, source_release_id, publication_id, calc_version, computed_at
  from mart.value_model_score_target
 where build_id = %(previous)s and supplier_party_id = any(%(keep)s)
"""

# 공고 줄도 달 성적과 같이 계보 열까지 그대로 옮긴다.
_COPY_ROUNDS_SQL = """
insert into mart.value_model_score_round
  (build_id, supplier_party_id, auction_attempt_id, auction_revision_id, award_month_kst, model_id,
   multiple_ten_thousandths, replay_awarded, in_sample, ticket_multiples, computed_in_build_id, source_release_id,
   publication_id, calc_version, computed_at)
select %(build_id)s, supplier_party_id, auction_attempt_id, auction_revision_id, award_month_kst, model_id,
       multiple_ten_thousandths, replay_awarded, in_sample, ticket_multiples, computed_in_build_id, source_release_id, publication_id,
       calc_version, computed_at
  from mart.value_model_score_round
 where build_id = %(previous)s and supplier_party_id = any(%(keep)s)
"""

_INSERT_ROUND_SQL = """
insert into mart.value_model_score_round
  (build_id, supplier_party_id, auction_attempt_id, auction_revision_id, award_month_kst, model_id,
   multiple_ten_thousandths, replay_awarded, in_sample, ticket_multiples, computed_in_build_id, source_release_id,
   publication_id, calc_version, computed_at)
values (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s::smallint[], %s, %s, %s, %s, %s)
"""

_INSERT_SCORE_SQL = """
insert into mart.value_model_score
  (build_id, supplier_party_id, award_month_kst, model_id, model_version, source, outcome,
   auction_count, expected_wins, replay_wins, expected_amount, replay_amount, actual_expected_wins,
   actual_replay_wins, actual_expected_amount, actual_replay_amount, wins_difference_low, wins_difference_high,
   amount_difference_low, amount_difference_high, computed_in_build_id, source_release_id, publication_id,
   calc_version, computed_at)
values (%s, %s, %s, %s, %s, 'replay', %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
"""

_FILL_CLOCK_SQL = "select clock_timestamp()"

_RECORD_FILL_SQL = """
update mart.build
   set fill_started_at = %s, fill_finished_at = clock_timestamp()
 where build_id = %s and status = 'building'
"""


@dataclass(frozen=True, slots=True)
class ScoreBuildPlan:
    """build 하나의 멱등 키와 계보다. 같은 계획으로 두 번 부르면 같은 build 하나가 된다."""

    source_release_id: UUID
    publication_id: UUID | None
    calc_version: str
    builder_version: str
    as_of: datetime
    started_at: datetime
    computed_at: datetime


@dataclass(frozen=True, slots=True)
class ComputeTarget:
    """이번 build에서 새로 계산할 업체와 재생 달 범위다."""

    supplier_party_id: int
    from_month: date
    to_month: date


@dataclass(frozen=True, slots=True)
class ScoreRow:
    """`mart.value_model_score` 한 줄이다. 금액·기대 낙찰은 적재 자리수로 이미 고정한 Decimal이다."""

    award_month: date
    model_id: ModelId
    model_version: str | None
    outcome: ScoreOutcome
    auction_count: int
    expected_wins: Decimal | None
    replay_wins: int | None
    expected_amount: Decimal | None
    replay_amount: Decimal | None
    actual_expected_wins: Decimal
    actual_replay_wins: int
    actual_expected_amount: Decimal
    actual_replay_amount: Decimal
    wins_difference_low: Decimal | None
    wins_difference_high: Decimal | None
    amount_difference_low: Decimal | None
    amount_difference_high: Decimal | None


@dataclass(frozen=True, slots=True)
class RoundRow:
    """`mart.value_model_score_round` 한 줄이다. 모델이 값을 낸 공고만 있다."""

    auction_attempt_id: int
    auction_revision_id: int
    award_month: date
    model_id: ModelId
    multiple_ten_thousandths: int
    replay_awarded: bool
    in_sample: bool
    # K2 줄에만 있는 값 목록이다(ADR 0148 결정 9). 첫 값은 `multiple_ten_thousandths`다.
    ticket_multiples: tuple[int, ...] | None


class PsycopgValueCheckStore:
    """연결 하나로 원장과 성적 표를 쓴다. 실패 기록만 별도 연결로 쓴다(원 연결이 깨졌을 수 있다)."""

    def __init__(self, connection: Any, connect: Callable[[], Any]) -> None:
        self._connection = connection
        self._connect = connect

    def _require_idle(self, operation: str) -> None:
        require_idle(
            self._connection,
            message=f"value check {operation} requires an idle repository connection",
            error_type=MartTransactionScopeError,
        )

    def open_build(
        self, plan: ScoreBuildPlan, compute: ComputeTarget | None
    ) -> OpenedMartBuild:
        key = {
            "calc_version": plan.calc_version,
            "source_release_id": plan.source_release_id,
            "publication_id": plan.publication_id,
        }
        self._require_idle("build open")
        with self._connection.transaction(), self._connection.cursor() as cursor:
            # 열이 아직 없으면 원장에 아무것도 남기지 않고 여기서 멈춘다. 채움에서야 실패하면 그 업체의 계산 오류로 남아 같은 달에 다시
            # 계산하지 않는다(`pending._due`).
            cursor.execute(_REQUIRE_COLUMNS_SQL)
            cursor.execute(_FIND_BUILD_SQL, key)
            existing = cursor.fetchone()
            build_id: int | None = None
            if existing is not None:
                status = str(existing[1])
                if status in {"active", "verified"}:
                    return OpenedMartBuild(
                        build_id=int(existing[0]),
                        status="active" if status == "active" else "verified",
                        row_count=None if existing[2] is None else int(existing[2]),
                    )
                if status == "superseded":
                    # 이미 발표됐다가 물린 입력이다. 키에 직전 활성 build가 실려 있어 정상 흐름에서는 오지 않는다.
                    raise MartBuildContractError(
                        "superseded value score build cannot be rebuilt"
                    )
                existing_id = int(existing[0])
                if status == "building":
                    self._delete_rows(cursor, existing_id)
                    build_id = existing_id
                else:
                    # 실패한 build는 `failed → building` 전이가 없다. 그 실패 기록은 대기 판정의 재료라 지우지 않는다. 새 회차의 키에는
                    # 직전 활성 build 뒤에 실패한 build 번호가 실리므로 정상 흐름에서는 같은 키가 오지 않는다(#1308).
                    raise MartBuildContractError(
                        f"failed value score build has the same key [build_id={existing_id}]"
                    )
            if build_id is None:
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
                        "value score build insertion returned no identity"
                    )
                build_id = int(created[0])
            if compute is not None:
                cursor.execute(
                    _INSERT_TARGET_SQL,
                    {
                        "build_id": build_id,
                        "party": compute.supplier_party_id,
                        "from_month": compute.from_month,
                        "to_month": compute.to_month,
                        "source_release_id": plan.source_release_id,
                        "publication_id": plan.publication_id,
                        "calc_version": plan.calc_version,
                        "computed_at": plan.computed_at,
                    },
                )
        return OpenedMartBuild(build_id=build_id, status="building", row_count=None)

    @staticmethod
    def _delete_rows(cursor: Any, build_id: int) -> None:
        cursor.execute(
            "delete from mart.value_model_score_round where build_id = %s",
            (build_id,),
        )
        cursor.execute(
            "delete from mart.value_model_score where build_id = %s", (build_id,)
        )
        cursor.execute(
            "delete from mart.value_model_score_target where build_id = %s",
            (build_id,),
        )

    def fill(
        self,
        plan: ScoreBuildPlan,
        build_id: int,
        *,
        previous_build_id: int | None,
        keep: Sequence[int],
        compute: ComputeTarget | None,
        rows: Sequence[ScoreRow],
        rounds: Sequence[RoundRow] = (),
        read_seconds: float,
        compute_seconds: float,
    ) -> int:
        """옮길 줄과 새 줄을 한 트랜잭션에 넣는다. 도중에 무너지면 그 build의 줄이 함께 되감긴다."""
        self._require_idle("score fill")
        with self._connection.transaction(), self._connection.cursor() as cursor:
            started = _fill_clock(cursor)
            if previous_build_id is not None and keep:
                params = {
                    "build_id": build_id,
                    "previous": previous_build_id,
                    "keep": list(keep),
                }
                cursor.execute(_COPY_TARGETS_SQL, params)
                cursor.execute(_COPY_SCORES_SQL, params)
                cursor.execute(_COPY_ROUNDS_SQL, params)
            if compute is not None:
                cursor.executemany(
                    _INSERT_SCORE_SQL,
                    [
                        (
                            build_id,
                            compute.supplier_party_id,
                            row.award_month,
                            row.model_id,
                            row.model_version,
                            row.outcome,
                            row.auction_count,
                            row.expected_wins,
                            row.replay_wins,
                            row.expected_amount,
                            row.replay_amount,
                            row.actual_expected_wins,
                            row.actual_replay_wins,
                            row.actual_expected_amount,
                            row.actual_replay_amount,
                            row.wins_difference_low,
                            row.wins_difference_high,
                            row.amount_difference_low,
                            row.amount_difference_high,
                            build_id,
                            plan.source_release_id,
                            plan.publication_id,
                            plan.calc_version,
                            plan.computed_at,
                        )
                        for row in rows
                    ],
                )
                cursor.executemany(
                    _INSERT_ROUND_SQL,
                    [
                        (
                            build_id,
                            compute.supplier_party_id,
                            item.auction_attempt_id,
                            item.auction_revision_id,
                            item.award_month,
                            item.model_id,
                            item.multiple_ten_thousandths,
                            item.replay_awarded,
                            item.in_sample,
                            None
                            if item.ticket_multiples is None
                            else list(item.ticket_multiples),
                            build_id,
                            plan.source_release_id,
                            plan.publication_id,
                            plan.calc_version,
                            plan.computed_at,
                        )
                        for item in rounds
                    ],
                )
                cursor.execute(
                    _UPDATE_TARGET_SECONDS_SQL,
                    {
                        "build_id": build_id,
                        "party": compute.supplier_party_id,
                        "read_seconds": Decimal(f"{read_seconds:.3f}"),
                        "compute_seconds": Decimal(f"{compute_seconds:.3f}"),
                    },
                )
                if cursor.rowcount != 1:
                    raise MartBuildContractError(
                        f"value score target record is missing [build_id={build_id}]"
                    )
            cursor.execute(
                "select count(*) from mart.value_model_score where build_id = %s",
                (build_id,),
            )
            counted = cursor.fetchone()
            _record_fill(cursor, build_id, started)
        return int(counted[0]) if counted is not None else 0

    def verify_build(
        self, plan: ScoreBuildPlan, build_id: int, row_count: int, target_count: int
    ) -> None:
        """넣었다고 센 수가 아니라 저장된 줄을 다시 센다. 부분 적재가 검증됨으로 통과하지 않게 한다(ADR 0010)."""
        self._require_idle("build verification")
        with self._connection.transaction(), self._connection.cursor() as cursor:
            cursor.execute(
                "select count(*) from mart.value_model_score where build_id = %s",
                (build_id,),
            )
            stored = cursor.fetchone()
            if stored is None or int(stored[0]) != row_count:
                raise MartBuildContractError(
                    f"value score row count differs from stored rows [build_id={build_id}]"
                )
            cursor.execute(
                "select count(*) from mart.value_model_score_target where build_id = %s",
                (build_id,),
            )
            stored_targets = cursor.fetchone()
            if stored_targets is None or int(stored_targets[0]) != target_count:
                raise MartBuildContractError(
                    f"value score target count differs from stored targets [build_id={build_id}]"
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
                    f"value score build was not building when verified [build_id={build_id}]"
                )

    def activate_build(self, plan: ScoreBuildPlan, build_id: int) -> None:
        """이전 활성을 물리고 새 build를 활성으로 올린다. 한 트랜잭션이므로 화면은 둘 중 하나만 본다. 회수 시한은 두지 않는다(모듈 설명)."""
        self._require_idle("build activation")
        with self._connection.transaction(), self._connection.cursor() as cursor:
            cursor.execute(
                """
                update mart.build
                   set status = 'superseded', superseded_at = %s, retain_until = null
                 where mart_name = 'value_model_score' and status = 'active'
                """,
                (plan.computed_at,),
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
                    f"value score build was not verified when activated [build_id={build_id}]"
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
            f"value score build was not building while filling [build_id={build_id}]"
        )
