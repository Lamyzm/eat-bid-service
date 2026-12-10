/**
 * @module 책임: 브라우저 요청 실패를 재시도·알림·보고가 함께 쓰는 갈래 하나로 나누고, 재시도 횟수와 대기 시간의 정책을 소유한다.
 */

/**
 * 브라우저 요청 실패의 갈래. 재시도와 보고가 각자 status를 세면 같은 실패가 자리마다 다른 뜻이 되므로(가이드 2-6 "끝 상태 하나")
 * 둘 다 이 갈래만 본다. 서버 렌더 로더가 "읽지 못함" 칸을 고르는 `api/_transport/http-problem.ts`의 `isUpstreamUnavailable`은
 * 다른 질문(이 실패를 화면 칸으로 말해도 되나)이라 따로 있다. 거기서는 예산에 걸려 끊긴 취소도 상대가 못 답한 것이지만, 여기서
 * 취소는 화면을 떠난 것이라 알릴 것이 없다.
 */
export type RequestFailureKind =
  /** 화면을 떠났거나 열쇠가 바뀌어 우리가 끊었다. 알릴 것도 보고할 것도 없다. */
  | 'aborted'
  /** 시간 예산을 넘겨 transport가 끊었다. */
  | 'timeout'
  /** HTTP 응답 없이 연결이 끊겼다(ky가 fetch의 `TypeError`를 `NetworkError`로 감싸 던진다). */
  | 'offline'
  /** 세션이 없다. 처리는 로그인 게이트의 몫이라 알리지도 보고하지도 않는다. */
  | 'unauthenticated'
  /** 서버가 잠시 뒤에 오라고 했다(429). */
  | 'throttled'
  /** 상류가 잠깐 무너졌다(408·5xx). */
  | 'unavailable'
  /** 같은 요청을 다시 보내도 같은 답인 거절(그 밖의 4xx, 계약 불일치). */
  | 'rejected'
  /** status도 이름도 없는 오류. 우리 코드의 결함일 가능성이 커서 재시도로 숨기지 않는다. */
  | 'unknown';

/** resource가 transport 오류를 업무 오류로 감싸도 `cause`를 따라 원래 실패를 찾는다. 끝없는 고리를 막는 깊이다. */
const MAX_CAUSE_DEPTH = 5;

interface FailureFacts {
  readonly name?: string;
  readonly status?: number;
}

function factsOf(value: unknown): FailureFacts | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const name = 'name' in value && typeof value.name === 'string' ? value.name : undefined;
  const status = 'status' in value && typeof value.status === 'number' ? value.status : undefined;
  return { name, status };
}

function kindOfFacts(facts: FailureFacts): RequestFailureKind | undefined {
  if (facts.name === 'AbortError') return 'aborted';
  if (facts.name === 'TimeoutError') return 'timeout';
  // 응답 자체가 없던 실패(연결 거절·DNS·소켓 끊김)는 ky가 `NetworkError`로 감싸 원래 `TypeError`를 cause에 둔다. 맨
  // `TypeError`는 queryFn 안의 `undefined.x` 같은 우리 결함이라 끊김으로 보면 재시도 뒤에 숨는다. 그래서 이름으로만 가른다.
  if (facts.name === 'NetworkError') return 'offline';
  // 계약 불일치는 2xx status를 실어 오지만 고칠 것은 우리 쪽이다. status보다 먼저 가른다.
  if (facts.name === 'ContractResponseError') return 'rejected';
  if (facts.status !== undefined) {
    if (facts.status === 401) return 'unauthenticated';
    if (facts.status === 429) return 'throttled';
    if (facts.status === 408 || facts.status >= 500) return 'unavailable';
    if (facts.status >= 400) return 'rejected';
  }
  return undefined;
}

/**
 * 오류 하나를 갈래로 나눈다. transport 오류 class를 import하지 않고 이름과 status로 읽는 이유: 이 판정을 쓰는 QueryClient는
 * shell 층이라 API 층을 import할 수 없고(`shell-boundary-import`), resource가 감싼 업무 오류도 `cause`로 같은 사실을 들고 있다.
 */
export function classifyRequestFailure(error: unknown): RequestFailureKind {
  let current: unknown = error;
  for (let depth = 0; depth < MAX_CAUSE_DEPTH && current !== undefined; depth += 1) {
    const facts = factsOf(current);
    if (facts === undefined) break;
    const kind = kindOfFacts(facts);
    if (kind !== undefined) return kind;
    current = (current as { readonly cause?: unknown }).cause;
  }
  return 'unknown';
}

/**
 * 브라우저 조회의 재시도는 TanStack 한 층에만 둔다(가이드 0절·F2). transport에도 두면 횟수가 곱해진다 — 2026-12-10 장부에서
 * 한 번 읽는 데 최대 12번을 셌다. 두 번인 까닭: 대기 1초+2초라 사용자가 실패를 3초 남짓 안에 안다.
 */
const READ_RETRY_LIMIT = 2;

/**
 * 시간 초과는 다시 보내지 않는다. 웹이 12초에 끊어도 DB는 `statement_timeout` 16초까지 첫 질의를 계속 돌리므로, 다시 보내면 같은
 * 계산이 겹쳐 쌓인다(2026-12-08 풀 고갈). DB 8초·API 10초가 들어와 안쪽이 먼저 끊게 되면(#571) 한 번으로 올릴 수 있다.
 */
const TIMEOUT_RETRY_LIMIT = 0;

export function shouldRetryRead(failureCount: number, error: unknown): boolean {
  switch (classifyRequestFailure(error)) {
    case 'timeout':
      return failureCount < TIMEOUT_RETRY_LIMIT;
    // 429를 곧장 실패로 내면 사람이 다시 눌러 부하가 더 커진다.
    case 'throttled':
    case 'unavailable':
    case 'offline':
      return failureCount < READ_RETRY_LIMIT;
    case 'aborted':
    case 'unauthenticated':
    case 'rejected':
    case 'unknown':
      return false;
  }
}

/**
 * 지수 대기의 첫 칸과 상한. Problem 응답은 Retry-After 머리를 싣지 않아 429도 같은 대기를 쓴다. 값은 TanStack 기본 대기와 같지만
 * 기본값에 기대지 않고 여기 적어 둔다 — 재시도 횟수와 대기가 한 파일에서 함께 읽혀야 실패까지 걸리는 시간을 셀 수 있다.
 */
const RETRY_DELAY_BASE_MILLISECONDS = 1_000;
const RETRY_DELAY_MAX_MILLISECONDS = 30_000;

export function retryDelayMilliseconds(failureCount: number): number {
  return Math.min(RETRY_DELAY_BASE_MILLISECONDS * 2 ** failureCount, RETRY_DELAY_MAX_MILLISECONDS);
}
