/**
 * @module 책임: driver가 던진 오류를 원인 사슬에서 찾아 PostgreSQL SQLSTATE·제약 이름·연결 실패로 분류하는 유일한 자리이고,
 * 코드가 이름으로 기대는 DB 제약의 목록을 소유한다.
 *
 * 왜 한 곳인가: drizzle은 driver 오류를 `DrizzleQueryError`로 한 겹 이상 감싸므로 바깥 `code`만 보면 놓친다. 이 사슬 걷기를
 * adapter마다 따로 두면 깊이·속성 이름(postgres.js `constraint_name`)이 갈리고, 어느 하나가 틀리면 경쟁 재시도가 503으로,
 * 409가 500으로 조용히 바뀐다(가이드 B10a, #571). SQLSTATE 문자열은 이 파일 밖에 쓰지 않는다(검사기 `sqlstate-outside-classifier`).
 */

/**
 * 코드가 제약 이름으로 판정을 가르는 제약이다. 이름은 DB에 실제로 생긴 이름이다 — Drizzle `unique("이름")`은 그 이름, 이름 없는
 * 기본키는 PostgreSQL 기본값 `<표>_pkey`다. 통합 시험(`postgres-constraints.integration.test.ts`)이 마이그레이션을 적용한 DB의
 * `pg_constraint`에 모두 있는지 본다. 이름이 틀리면 판정이 조용히 "모르는 위반"(결함)으로 떨어지기 때문이다.
 */
export const KNOWN_CONSTRAINTS = Object.freeze({
  /** 같은 Google 계정의 첫 로그인이 동시에 두 번 오면 진 쪽이 다시 읽는다. */
  identitySubject: "identity_subject_provider_issuer_subject_key",
  /** 같은 계정의 기본 워크스페이스 만들기가 겹치면 진 쪽이 다시 읽는다. */
  principalDefaultWorkspace: "principal_default_workspace_pkey",
  /** 같은 품목·지역의 시장 자리 기간이 겹치면 운영자에게 겹침으로 거절한다. */
  marketSeatNoOverlap: "market_seat_no_overlap",
  /** 한 사업장 주장은 한 워크스페이스만 가진다. */
  seatBusinessClaimOneWorkspace: "seat_business_claim_one_workspace",
  /** `on conflict on constraint`로 같은 화면 값 기록을 갱신한다. */
  bidDisplayRecordShownValue: "bid_display_record_shown_value_key",
  /** `on conflict on constraint`로 같은 eaT 관측 내용을 갱신한다. */
  businessEatObservationContent: "business_eat_observation_content_key",
});

export type KnownConstraint = (typeof KNOWN_CONSTRAINTS)[keyof typeof KNOWN_CONSTRAINTS];

const knownConstraintNames: ReadonlySet<string> = new Set(Object.values(KNOWN_CONSTRAINTS));

export type PostgresFailure =
  /** 아는 제약의 unique 위반(23505)이다. 모르는 제약은 `defect`로 둔다 — 우리가 예상하지 못한 경쟁이라 결함이다. */
  | { readonly kind: "unique-violation"; readonly constraint: KnownConstraint }
  /** 아는 제약의 배제 위반(23P01)이다. */
  | { readonly kind: "exclusion-violation"; readonly constraint: KnownConstraint }
  /** DB가 지금 일을 받을 수 없다: 질의 시간 초과·연결 한도·연결 실패·종료 중. 503의 원인이다. */
  | { readonly kind: "unavailable"; readonly reason: string }
  /** 직렬화 실패·교착·잠금 대기 초과. 같은 요청을 다시 하면 될 수 있다. */
  | { readonly kind: "conflict"; readonly reason: string }
  /** 문자열 길이 초과처럼 값이 칸에 맞지 않는다. */
  | { readonly kind: "invalid-value"; readonly reason: string }
  /** PostgreSQL 오류지만 위 어디에도 들지 않는다 — 모르는 제약 위반 포함. 결함이다. */
  | { readonly kind: "defect"; readonly sqlState: string; readonly constraint: string | null };

/**
 * SQLSTATE 꼴이다. PostgreSQL 부록 A의 class는 두 자리 숫자이거나 F0·HV·P0·XX뿐이라, `EPIPE`처럼 다섯 글자인
 * Node 소켓 code를 SQLSTATE로 잘못 읽지 않게 class를 좁힌다.
 */
const SQLSTATE = /^(?:[0-9]{2}|F0|HV|P0|XX)[0-9A-Z]{3}$/u;
/** 원인 사슬을 따라갈 최대 깊이다. 순환 `cause`에서 멈추게 한다(Infisical `lib/errors/postgres.ts`와 같은 깊이). */
const MAX_CAUSE_DEPTH = 5;

/**
 * postgres.js가 연결 수준 실패에 붙이는 `code`다(`postgres@3.4.x` `cjs/src/errors.js` `connection()`). SQLSTATE가 없는
 * 맨 `Error`이고 문구는 `write CONNECT_TIMEOUT host:port` 꼴이다. 문구보다 code가 판이 바뀌어도 덜 흔들려 code로 안다.
 * driver 판이 이 code를 바꾸면 `postgres-constraints.integration.test.ts`의 실제 연결 실패 시험이 잡는다.
 * postgres.js는 풀이 다 차도 질의를 줄 세워 기다릴 뿐 끊지 않으므로 "풀 대기 끊김" 오류는 없다(ADR 0109 초안).
 */
const DRIVER_CONNECTION_CODES: ReadonlySet<string> = new Set([
  "CONNECT_TIMEOUT",
  "CONNECTION_CLOSED",
  "CONNECTION_ENDED",
  "CONNECTION_DESTROYED",
  "ECONNREFUSED",
  "ECONNRESET",
  "EPIPE",
  "ETIMEDOUT",
  "EHOSTUNREACH",
  "ENOTFOUND",
  "EAI_AGAIN",
]);

/**
 * 사용 불가로 보는 SQLSTATE다. 57014는 statement_timeout, 53300은 연결 한도, 57P0x는 종료·기동 중, 25P03은
 * idle_in_transaction_session_timeout이 세션을 끝낸 것이다(그 연결의 트랜잭션은 이미 되돌아갔다).
 */
const UNAVAILABLE_SQLSTATES: ReadonlySet<string> = new Set([
  "57014",
  "53000",
  "53100",
  "53200",
  "53300",
  "57P01",
  "57P02",
  "57P03",
  "25P03",
]);
const CONFLICT_SQLSTATES: ReadonlySet<string> = new Set(["40001", "40P01", "55P03"]);
const INVALID_VALUE_SQLSTATES: ReadonlySet<string> = new Set(["22001"]);
const UNIQUE_VIOLATION = "23505";
const EXCLUSION_VIOLATION = "23P01";

type Candidate = { code?: unknown; constraint_name?: unknown; constraint?: unknown; cause?: unknown };

function* causeChain(error: unknown): Generator<Candidate> {
  let current: unknown = error;
  for (let depth = 0; depth < MAX_CAUSE_DEPTH; depth += 1) {
    if (typeof current !== "object" || current === null) return;
    yield current as Candidate;
    try {
      current = (current as Candidate).cause;
    } catch {
      return;
    }
  }
}

/** 원인 사슬에서 첫 PostgreSQL 오류(SQLSTATE가 있는 것)를 찾는다. */
export function findPostgresError(error: unknown): { readonly sqlState: string; readonly constraint: string | null } | null {
  for (const candidate of causeChain(error)) {
    if (typeof candidate.code !== "string" || !SQLSTATE.test(candidate.code)) continue;
    const name = candidate.constraint_name ?? candidate.constraint;
    return { sqlState: candidate.code, constraint: typeof name === "string" ? name : null };
  }
  return null;
}

function connectionFailureCode(error: unknown): string | null {
  for (const candidate of causeChain(error)) {
    if (typeof candidate.code === "string" && DRIVER_CONNECTION_CODES.has(candidate.code)) return candidate.code;
  }
  return null;
}

/**
 * driver 오류를 분류한다. PostgreSQL·driver 오류가 아니면 `null`이다(호출자가 그대로 다시 던진다).
 * SQLSTATE가 있는 오류를 연결 실패보다 먼저 본다 — 연결이 살아 있으면 서버가 준 판정이 더 구체적이다.
 */
export function classifyPostgresFailure(error: unknown): PostgresFailure | null {
  const postgres = findPostgresError(error);
  if (postgres !== null) {
    const { sqlState, constraint } = postgres;
    if ((sqlState === UNIQUE_VIOLATION || sqlState === EXCLUSION_VIOLATION)
      && constraint !== null && knownConstraintNames.has(constraint)) {
      return {
        kind: sqlState === UNIQUE_VIOLATION ? "unique-violation" : "exclusion-violation",
        constraint: constraint as KnownConstraint,
      };
    }
    if (UNAVAILABLE_SQLSTATES.has(sqlState) || sqlState.startsWith("08")) return { kind: "unavailable", reason: sqlState };
    if (CONFLICT_SQLSTATES.has(sqlState)) return { kind: "conflict", reason: sqlState };
    if (INVALID_VALUE_SQLSTATES.has(sqlState)) return { kind: "invalid-value", reason: sqlState };
    return { kind: "defect", sqlState, constraint };
  }
  const connection = connectionFailureCode(error);
  return connection === null ? null : { kind: "unavailable", reason: connection };
}

/** 그 제약들 중 하나의 unique 위반인가. 경쟁에서 진 쓰기를 다시 읽을지 가르는 데만 쓴다. */
export function isKnownUniqueViolation(error: unknown, constraints: readonly KnownConstraint[]): boolean {
  const failure = classifyPostgresFailure(error);
  return failure?.kind === "unique-violation" && constraints.includes(failure.constraint);
}

/** 위반한 아는 배제 제약 이름이다. 모르는 제약이면 `null`이다. */
export function violatedKnownExclusion(error: unknown): KnownConstraint | null {
  const failure = classifyPostgresFailure(error);
  return failure?.kind === "exclusion-violation" ? failure.constraint : null;
}

/**
 * 같은 요청을 잠시 뒤 다시 하면 될 수 있는 DB 실패인가. 전역 필터가 감싸지 않은 오류를 503으로 닫는 데 쓴다.
 * 사용 불가(연결·시간 제한)와 동시성 충돌(직렬화 실패·교착·잠금 대기 초과)을 함께 본다 — 둘 다 요청이 틀린 게 아니라
 * 그 순간 DB 사정이라 500 결함으로 남기면 운영자가 결함 로그에서 장애를 찾게 된다.
 */
export function isTransientDatabaseFailure(error: unknown): boolean {
  const kind = classifyPostgresFailure(error)?.kind;
  return kind === "unavailable" || kind === "conflict";
}
