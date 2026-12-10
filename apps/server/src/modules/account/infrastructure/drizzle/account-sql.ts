/**
 * @module 책임: 계정 저장 질의가 공유하는 데이터베이스 handle 계약과 driver 값 해석 규칙을 소유한다.
 */
import { Temporal } from "@eatbid/domain";
import type { SQL } from "drizzle-orm";
import { isKnownUniqueViolation, KNOWN_CONSTRAINTS } from "../../../../platform/database/postgres-failure";

export interface AccountDatabase {
  execute(query: SQL): Promise<unknown>;
  transaction<A>(work: (transaction: AccountDatabase) => Promise<A>): Promise<A>;
}

// 시각을 UTC canonical 텍스트로 좁혀 받는다. driver 시간 표현을 이름으로 부를 수 있는 파일은
// `drizzle-auction-reader.ts` 하나이므로(AGENTS 17) 조회가 표현을 먼저 좁힌다.
export const UTC_INSTANT_FORMAT = 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"';
export const BUSINESS_NUMBER_SCHEME = "eat:business-number";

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

/**
 * 계정 초기화가 동시 첫 로그인 경쟁에서 졌는가. 놓치면 진 트랜잭션이 재시도 대신 503이 되고, 사용자는 정상 경쟁을 장애로
 * 본다. 반대로 아무 unique 위반이나 경쟁으로 읽으면 다른 제약을 어긴 결함을 조용히 한 번 더 돌린다. 그래서 초기화가 실제로
 * 다투는 두 제약만 본다(원인 사슬 걷기와 제약 이름은 `platform/database/postgres-failure.ts`가 소유한다).
 */
export function isAccountInitializationRace(error: unknown): boolean {
  return isKnownUniqueViolation(error, [KNOWN_CONSTRAINTS.identitySubject, KNOWN_CONSTRAINTS.principalDefaultWorkspace]);
}
