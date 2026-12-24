"""모듈 책임: run·source release의 failure_category 어휘와 예외→카테고리→exit code 대응을 소유한다."""

from __future__ import annotations

from collections.abc import Mapping

from psycopg import OperationalError
from psycopg import errors as postgres_errors

CONFIGURATION = "CONFIGURATION"
DATA_QUARANTINED = "DATA_QUARANTINED"
TRANSIENT_NETWORK = "TRANSIENT_NETWORK"
SOURCE_THROTTLED = "SOURCE_THROTTLED"
SOURCE_CONTRACT = "SOURCE_CONTRACT"
PROJECTION_CONTRACT = "PROJECTION_CONTRACT"
# 프로세스 종료 어휘가 아니라 저장된 상태에만 쓰는 category다. OOM·중단·노드 유실처럼 결론 없이
# 끝난 실행을 닫을 때 exit code가 말해 주지 않는 원인을 그대로 적는다. 닫는 쪽은 운영자(EAT-122)이거나, 끊긴 정시 회차라면
# 다음 회차다(ADR 0135).
INTERRUPTED = "INTERRUPTED"

# 왜: workflow 실패 파라미터와 운영 문서가 이 숫자에 묶여 있으므로 카테고리와 짝을 바꾸지 않는다.
# sysexits 자리를 그대로 써서 pod 종료 코드만 봐도 카테고리를 되짚을 수 있다. PROJECTION_CONTRACT와
# INTERRUPTED는 프로세스 종료 어휘가 아니라 저장된 상태에만 쓰이므로 여기에 없다.
EXIT_CODE_BY_CATEGORY: Mapping[str, int] = {
    CONFIGURATION: 64,
    DATA_QUARANTINED: 65,
    TRANSIENT_NETWORK: 69,
    SOURCE_THROTTLED: 75,
    SOURCE_CONTRACT: 76,
}

# 왜: planned release를 닫을 때 적을 수 있는 어휘다. 운영자가 fail-release로 고르거나, 다음 회차가 끊긴 정시 회차를 닫으며
# run에 남은 범주를 옮길 때 이 목록 안의 것만 쓴다(ADR 0135). 죽은 pod의 exit code를
# 그대로 옮기는 프로세스 어휘에 INTERRUPTED를 더한 것이고, PROJECTION_CONTRACT는 검증을 통과한 뒤의
# 실패라 봉인되지 않은 release에는 맞지 않는다.
OPERATOR_CLOSE_CATEGORIES: frozenset[str] = frozenset(EXIT_CODE_BY_CATEGORY) | {INTERRUPTED}

# 왜: 정규화·검증에 들어가기 전에 닫힌 실패들이다. 남은 것이 보존된 raw 관측뿐이라 publication에
# 검증 시각이 없고 topology가 부분일 수 있다는 구조가 이 카테고리들에서 모두 같다. 그래서 이 모양의
# run은 원본을 다시 해석하는 replay로 복구하는 것이 옳고, 그중 TRANSIENT_NETWORK는 원인이 우리
# 해석이 아니라 전송이라 특히 재실행이 정답이다. 여기 없는 PROJECTION_CONTRACT는 이미 검증을
# 통과해 publication을 얼린 뒤의 실패라 부분 topology를 허용하면 안 된다.
PRE_VALIDATION_FAILURE_CATEGORIES: frozenset[str] = frozenset(
    {
        DATA_QUARANTINED,
        SOURCE_CONTRACT,
        SOURCE_THROTTLED,
        TRANSIENT_NETWORK,
    }
)


def failure_category_for_error(error: Exception) -> str:
    """왜: exit code와 DB failure_category가 각자 판정하면 운영자가 pod 종료 코드와 run 표에서 서로
    다른 원인을 읽는다. 두 표현이 같은 판정을 쓰도록 예외 분류를 이 한 곳에만 둔다."""
    # 이 모듈은 pipeline과 source가 함께 의존하는 어휘 소유자라, 예외 클래스를 top-level에서
    # 끌어오면 import cycle이 생긴다. 분류 시점에만 필요하므로 함수 안에서 가져온다.
    from eatbid.failures.errors import (
        PublicationFailedError,
        SourceContractError,
        SourceThrottledError,
        SourceUnavailableError,
    )
    from eatbid.pipeline.normalize import DataQuarantinedError

    # validate가 기록한 category를 그대로 exit code로 옮긴다. 프로세스 어휘에 없는 category가
    # 오면 아래 CONFIGURATION으로 떨어져 "코드가 예상 못 한 상태"로 드러난다.
    if (
        isinstance(error, PublicationFailedError)
        and error.failure_category in EXIT_CODE_BY_CATEGORY
    ):
        return error.failure_category
    if isinstance(error, DataQuarantinedError):
        return DATA_QUARANTINED
    if isinstance(error, SourceThrottledError):
        return SOURCE_THROTTLED
    # 왜: 응답 자체가 오지 않은 일시 장애는 이미 상한까지 재시도한 뒤에만 여기 온다. 계약 위반과
    # 같은 카테고리로 묶으면 운영이 "코드를 고쳐야 하는 실패"로 오독한다.
    if isinstance(error, SourceUnavailableError):
        return TRANSIENT_NETWORK
    if isinstance(error, SourceContractError):
        return SOURCE_CONTRACT
    # 왜: 교착·직렬화 충돌·잠금 대기 초과는 PostgreSQL이 "다른 transaction과 부딪혔으니 다시 하라"고
    # 돌려주는 오류다. 코드나 설정을 고쳐야 한다는 뜻이 아니므로 CONFIGURATION(64)에 두면 운영이 원인을
    # 반대로 읽는다 — 2026-09 daily-reconcile 두 창의 project가 core.organization 교착으로 죽었는데 exit 64로
    # 남아 설정 사고처럼 보였다(EAT-296). 다시 돌리면 풀리는 일시 장애라는 점이 전송 실패와 같아 새 어휘를
    # 만들지 않고 TRANSIENT_NETWORK(69)로 모은다. workflow는 exit code로 분기하지 않으므로 이동의 영향은
    # 종료 코드와 기록되는 category뿐이다. 우리 예외로 감싼 경우는 감싼 쪽이 의미를 정했으므로 보지 않는다.
    if isinstance(
        error,
        (
            postgres_errors.DeadlockDetected,
            postgres_errors.SerializationFailure,
            postgres_errors.LockNotAvailable,
        ),
    ):
        return TRANSIENT_NETWORK
    return CONFIGURATION


# 서버가 "지금은 안 되니 다시 하라"고 돌려주는 SQLSTATE다: 연결 예외(08 계열), 서버 내림·재시작(57P01~03), 연결 수 초과(53300), 직렬화·교착·
# 잠금 대기 초과(40001·40P01·55P03). 57014(질의 취소·statement_timeout)와 53100·53200(디스크·메모리 부족)은 같은 일을 다시 해도 또 걸리므로
# 넣지 않는다.
_TRANSIENT_SQLSTATES = frozenset(
    {"57P01", "57P02", "57P03", "53300", "40001", "40P01", "55P03"}
)


def is_transient_database_error(error: Exception) -> bool:
    """같은 입력으로 다시 하면 풀릴 수 있는 DB 오류인가. 소켓이 끊기면 psycopg가 SQLSTATE 없는 `OperationalError`를 낸다.

    왜 `failure_category_for_error`를 넓히지 않나: 수집 chunk는 TRANSIENT_NETWORK를 "다음 건을 이어서 부른다"로 읽는다
    (`pipeline/chunk.py`). 연결이 끊긴 것까지 그 범주로 보내면 기록할 연결 없이 소스를 계속 부른다. 그래서 다시 계산할지를 정하는
    업체 재생(`value_check/job.py`)만 이 판정을 쓴다. 이때 pod 종료 코드는 전과 같이 64다.
    """
    if not isinstance(error, OperationalError):
        return False
    state = error.sqlstate
    return state is None or state.startswith("08") or state in _TRANSIENT_SQLSTATES
