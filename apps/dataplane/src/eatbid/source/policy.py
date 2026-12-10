"""모듈 책임: 소스를 부르는 정중함 숫자(시간 제한·일시 실패 재시도 예산·차단 보류 간격)의 유일한 출처다.

왜 한 파일인가: 같은 숫자가 설정 기본값과 client·재시도 값 객체 기본값에 두 벌로 적혀 있으면, 한쪽만
고친 날 설정 없이 조립한 client와 운영 pod가 서로 다른 예산으로 돈다. 이 파일의 diff가 곧 소스 정책
변경 기록이다(가이드 `코드패턴-크롤러` §0-3, #579). 환경변수는 운영에서 이 값을 덮어쓸 수 있을 뿐
기본값을 따로 갖지 않는다.

값은 모두 단위가 드러나는 `timedelta`다. 초 정수로 바꾸는 자리는 환경변수를 읽는 `config.py` 하나다.
"""

from __future__ import annotations

from datetime import timedelta

# 소스 HTTP 시간 제한. eaT 응답은 큰 목록도 수 초 안에 오므로 read만 넉넉히 둔다.
SOURCE_CONNECT_TIMEOUT = timedelta(seconds=10)
SOURCE_READ_TIMEOUT = timedelta(seconds=30)
SOURCE_WRITE_TIMEOUT = timedelta(seconds=10)
SOURCE_POOL_TIMEOUT = timedelta(seconds=10)

# 일시 실패(연결·전송 오류, 5xx) 재시도 예산. 총 30초 예산은 2026-09-07~09 backfill에서 몇 초짜리 소스
# 흔들림에도 한 달 창을 통째로 죽였다(EAT-122). 5·10·20·40초로 1분 남짓의 장애를 흡수하되, 소스를
# 붙잡는 시간이 chunk 하나 길이에 2분을 더한 정도에 머무는 선이다. 403·429는 여기서 재시도하지 않고
# 아래 보류로 간다(상대의 의사 표시다).
RETRY_MAX_ATTEMPTS = 5
RETRY_INITIAL_BACKOFF = timedelta(seconds=5)
RETRY_BACKOFF_MULTIPLIER = 2
RETRY_MAX_TOTAL_BACKOFF = timedelta(seconds=120)

# 403·429 뒤 정시 실행을 쉬게 하는 보류 길이. 지난 `RECENT_HOLD_WINDOW` 안의 보류 수가 늘수록 두 배씩
# 길어지고 마지막 값이 상한이다. 같은 간격으로 두드리면 차단이 굳는다(ADR 0055).
HOLD_STEPS: tuple[timedelta, ...] = (
    timedelta(minutes=15),
    timedelta(minutes=30),
    timedelta(hours=1),
    timedelta(hours=2),
    timedelta(hours=4),
    timedelta(hours=8),
    timedelta(hours=16),
    timedelta(hours=24),
)
RECENT_HOLD_WINDOW = timedelta(hours=24)


def whole_seconds(duration: timedelta) -> int:
    """환경변수 기본값처럼 초 정수만 받는 경계에서 쓴다. 초 단위로 떨어지지 않는 값은 정책 오류다."""
    seconds, remainder = divmod(duration, timedelta(seconds=1))
    if remainder:
        raise ValueError("source policy duration must be whole seconds")
    return int(seconds)
