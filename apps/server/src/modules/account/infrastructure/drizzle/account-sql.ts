/**
 * @module 책임: 계정 저장 질의가 공유하는 데이터베이스 handle 계약과 driver 값 해석 규칙을 소유한다.
 */
import { Temporal } from "@eatbid/domain";
import { sql, type SQL } from "drizzle-orm";

export interface AccountDatabase {
  execute(query: SQL): Promise<unknown>;
  transaction<A>(work: (transaction: AccountDatabase) => Promise<A>): Promise<A>;
}

// 시각을 UTC canonical 텍스트로 좁혀 받는다. driver 시간 표현을 이름으로 부를 수 있는 파일은
// `drizzle-auction-reader.ts` 하나이므로(AGENTS 17) 조회가 표현을 먼저 좁힌다.
export const UTC_INSTANT_FORMAT = 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"';

const UNIQUE_VIOLATION = "23505";

export function rows<Row>(result: unknown): Row[] {
  return Array.isArray(result) ? result as Row[] : [];
}

export function identifier(value: string | bigint): bigint {
  const parsed = typeof value === "bigint" ? value : BigInt(value);
  if (parsed <= 0n) throw new TypeError("Database ID must be a positive bigint");
  return parsed;
}

export function instantOf(value: string): Temporal.Instant {
  try {
    return Temporal.Instant.from(value);
  } catch {
    throw new TypeError("Database timestamp is invalid");
  }
}

export type Count = string | bigint | number;

/** 세지 못한 값(음수·정수가 아닌 수)을 0으로 메우지 않는다. */
export function count(value: Count | null | undefined): number {
  const parsed = Number(value ?? 0);
  if (!Number.isSafeInteger(parsed) || parsed < 0) throw new TypeError("Database count is invalid");
  return parsed;
}

export function at(instant: { toString(): string }): SQL {
  return sql`${instant.toString()}::timestamptz`;
}

/** driver가 text[]를 배열로 주지 않고 리터럴 문자열로 줄 때가 있어 둘 다 받는다. 메일에는 `,`·`"`가 없다(공급자가 검증한 주소). */
export function textArray(value: readonly string[] | string): readonly string[] {
  if (Array.isArray(value)) return value;
  const inner = String(value).replace(/^\{|\}$/g, "");
  return inner === "" ? [] : inner.split(",").map((item) => item.replace(/^"|"$/g, ""));
}

/**
 * Drizzle은 driver 오류를 `DrizzleQueryError`로 감싸므로 최상위 `code`만 보면 23505를 놓친다. 놓치면
 * 동시 초기화에서 진 트랜잭션이 재시도 대신 503이 되고, 사용자는 정상 경쟁을 장애로 본다. 원인 사슬은
 * 순환이나 과도한 깊이를 만들지 않도록 제한해서만 따라간다.
 */
export function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 5; depth += 1) {
    if (typeof current !== "object" || current === null) return false;
    if ((current as { code?: unknown }).code === UNIQUE_VIOLATION) return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}
