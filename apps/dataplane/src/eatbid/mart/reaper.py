"""모듈 책임: `retain_until`이 지난 superseded build의 mart 행을 회수하고 build 원장 행은 계보로 남긴다.

ADR 0034가 허용한 유일한 공개 mart 행 삭제다. "회수됐다"는 사실을 원장에 열로 더하지 않는 이유는 원장의
불변 규칙(활성·물린 build의 계보 열은 바꾸지 못한다)에 예외를 내지 않기 위해서다 — 회수 여부는 "그
build의 행이 없다"로 파생된다(EAT-254). 1일 보존인 mart가 하루 66번 물리면서 900 build·20GB가 쌓였고
그중 활성은 셋뿐이었다.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Any, Literal

from eatbid.mart.models import MartName
from eatbid.mart.repository import MartTransactionScopeError
from eatbid.transaction_scope import require_idle

# 어느 mart든 build마다 함께 적는 부속 표(보유율·제외)다. 재개·회수가 build의 행을 지울 때 함께 지운다 — 하나라도
# 빠지면 재개한 build가 같은 grain을 다시 넣다 끊기거나 남은 부속 행의 FK가 build 삭제를 막는다. 쓰기 지도 검사가
# 표 이름을 리터럴로 읽으므로 문장을 그대로 적는다.
_BUILD_SIDE_DELETES: tuple[str, ...] = (
    "delete from mart.build_coverage where build_id = %s",
    "delete from mart.build_exclusion_month where build_id = %s",
    "delete from mart.build_stale_auction where build_id = %s",
    # 업체 이력의 품목 다리다. 이력 줄에 FK cascade로 매달지 못해 build 단위로 지운다(`postgres_repository.py`와 같은 목록).
    "delete from mart.firm_round_item where build_id = %s",
)


# 학습 맞춤 값 build는 일반 mart 목록(`MartName`)에 들지 않지만(과거 기록 예약이 다시 만들지 않는다) 물리면 같은 규칙으로
# 회수한다(ADR 0076 결정 2). 모형 build는 시한을 두지 않아 여기 오지 않는다.
ReapableMart = MartName | Literal["learned_pick_value"]


@dataclass(frozen=True, slots=True)
class ReapTarget:
    mart_name: ReapableMart
    table: str


# mart 이름과 표 이름이 같지만 둘로 적는 이유는 write-map gate가 실행 시점 표 이름 쓰기를
# `table="..."` 리터럴로 잇기 때문이다. 새 mart를 더하면 `MART_TABLES`와 함께 여기도 움직인다.
REAP_TARGETS: tuple[ReapTarget, ...] = (
    ReapTarget(mart_name="org_round_summary", table="org_round_summary"),
    ReapTarget(
        mart_name="win_rate_distribution_monthly", table="win_rate_distribution_monthly"
    ),
    ReapTarget(mart_name="open_auction_snapshot", table="open_auction_snapshot"),
    ReapTarget(mart_name="learned_pick_value", table="learned_pick_value"),
    ReapTarget(mart_name="firm_round_entry", table="firm_round_entry"),
    ReapTarget(mart_name="firm_directory", table="firm_directory"),
)

# 회수 시한이 지났고 아직 회수되지 않은 superseded build다. `for update`를 잡지 않는 이유는 superseded는
# 종착 상태라 누구도 바꾸지 않고, 행 삭제 자체는 표의 trigger가 build 상태로 다시 거르기 때문이다.
#
# 활성 업체 목록이 숫자를 센 업체 이력 build는 물렸어도 회수하지 않는다. 같은 밤 이력만 활성이 되고 목록이 실패하면 활성 목록은
# 다음 밤까지 옛 이력 build를 `entry_build_id`로 가리킨다. 그 행을 지우면 목록의 12달 숫자를 다시 셀 근거가 사라진다(AGENTS 7).
# 다음 목록이 활성이 되면 조건이 풀려 다음 회차에 회수된다. 감시(`monitoring/expectations.py`의 mart-reap-lag)도 같은 조건으로 뺀다.
_EXPIRED_BUILDS_SQL = """
select build.build_id, build.mart_name, build.retain_until
  from mart.build as build
 where build.status = 'superseded'
   and build.retain_until < %(as_of)s
   and not exists (
     select 1
       from mart.build as directory_build
       join mart.firm_directory as directory on directory.build_id = directory_build.build_id
      where directory_build.mart_name = 'firm_directory'
        and directory_build.status = 'active'
        and directory.entry_build_id = build.build_id
   )
 order by build.retain_until, build.build_id
"""


@dataclass(frozen=True, slots=True)
class ReapedBuild:
    build_id: int
    mart_name: ReapableMart
    rows_deleted: int
    retain_until: datetime


@dataclass(frozen=True, slots=True)
class ReapReport:
    as_of: datetime
    reaped: tuple[ReapedBuild, ...]

    @property
    def rows_deleted(self) -> int:
        return sum(item.rows_deleted for item in self.reaped)

    def to_document(self) -> dict[str, object]:
        return {
            "reaped_builds": len(self.reaped),
            "deleted_rows": self.rows_deleted,
            "builds": [
                {
                    "build_id": item.build_id,
                    "mart_name": item.mart_name,
                    "rows_deleted": item.rows_deleted,
                    "retain_until": item.retain_until.isoformat(),
                }
                for item in self.reaped
            ],
        }


def reap_expired_builds(connection: Any, *, as_of: datetime) -> ReapReport:
    """시한이 지난 build를 하나씩 회수한다. build마다 commit하므로 중간에 죽어도 지운 만큼은 남고, 다시
    부르면 남은 것부터 이어 간다. 이미 행이 없는 build는 보고에 실리지 않는다 — 같은 명령을 매일 불러도
    보고는 그날 실제로 지운 것만 말한다."""
    # 남의 트랜잭션 위에서 시작하면 아래 build별 블록이 savepoint가 되어 "build마다 commit"이 거짓이 된다.
    # 바깥이 되감기면 지웠다고 보고한 행이 그대로 돌아온다(ADR 0059).
    require_idle(
        connection,
        message="mart reap requires an idle repository connection",
        error_type=MartTransactionScopeError,
    )
    tables = {target.mart_name: target.table for target in REAP_TARGETS}
    # 목록 읽기도 블록 안에서 끝낸다. 블록 없이 읽으면 psycopg가 연 암묵 트랜잭션이 첫 build의 삭제까지
    # 이어져, 회수 단위가 "build 하나"가 아니라 "목록 + 첫 build"가 된다.
    with connection.transaction(), connection.cursor() as cursor:
        cursor.execute(_EXPIRED_BUILDS_SQL, {"as_of": as_of})
        expired = [(int(row[0]), str(row[1]), row[2]) for row in cursor.fetchall()]
    reaped: list[ReapedBuild] = []
    for build_id, mart_name, retain_until in expired:
        table = tables.get(mart_name)
        if table is None:
            raise ValueError(f"unknown mart in build ledger [mart={mart_name}]")
        # build 하나의 회수가 한 단위다. 블록을 나가며 commit하므로 뒤 build에서 죽어도 여기까지는 남는다.
        with connection.transaction(), connection.cursor() as cursor:
            cursor.execute(f"delete from mart.{table} where build_id = %s", (build_id,))
            rows_deleted = int(cursor.rowcount)
            # 보유율·제외 부속 행도 그 build의 산출물이다. 행이 없는 build의 부속 사실은 아무것도 설명하지 않는다.
            coverage_deleted = 0
            for statement in _BUILD_SIDE_DELETES:
                cursor.execute(statement, (build_id,))
                coverage_deleted += int(cursor.rowcount)
        if rows_deleted or coverage_deleted:
            reaped.append(
                ReapedBuild(
                    build_id=build_id,
                    mart_name=mart_name,  # type: ignore[arg-type]
                    rows_deleted=rows_deleted,
                    retain_until=retain_until,
                )
            )
    return ReapReport(as_of=as_of, reaped=tuple(reaped))
