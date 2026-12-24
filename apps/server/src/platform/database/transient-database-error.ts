/**
 * @module 책임: 같은 읽기를 곧바로 다시 하면 풀릴 수 있는 PostgreSQL 오류인지를 driver 코드로 가르는 규칙을 소유한다.
 *
 * 연결 끊김, 서버 재시작, 교착·직렬화·잠금 대기 초과만 참이다. 권한(42501)·표 없음(42P01)·문장 취소(57014)는 다시 해도 같고, 연결 수
 * 초과(53300)는 바로 다시 하면 부하만 더하므로 넣지 않는다.
 */
const TRANSIENT_CODES: ReadonlySet<string> = new Set([
  "40001",
  "40P01",
  "55P03",
  "57P01",
  "57P02",
  "57P03",
  "CONNECTION_CLOSED",
  "CONNECTION_DESTROYED",
  "CONNECT_TIMEOUT",
  "ECONNREFUSED",
  "ECONNRESET",
  "EPIPE",
  "ETIMEDOUT",
]);

/** adapter가 driver 오류를 `cause`에 싸서 올리므로 따라간다. 순환하는 cause에서 멈추도록 깊이를 둔다. */
const MAX_CAUSE_DEPTH = 5;

export function isTransientDatabaseError(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < MAX_CAUSE_DEPTH && current instanceof Error; depth += 1) {
    const code = (current as Error & { readonly code?: unknown }).code;
    // SQLSTATE 08 부류(다섯 글자)는 연결 예외다.
    if (typeof code === "string" && (TRANSIENT_CODES.has(code) || /^08[0-9A-Z]{3}$/.test(code))) return true;
    current = current.cause;
  }
  return false;
}
