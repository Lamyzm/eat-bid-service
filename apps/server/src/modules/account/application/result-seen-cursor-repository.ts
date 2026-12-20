/**
 * @module 책임: workspace의 사람마다 하나인 결과 '확인함' 커서의 읽기 port와 쓰기 port, 그 키·결과 record와 예상 실패를 정의한다
 * (ADR 0129 결정 2).
 *
 * 읽기와 쓰기를 다른 port로 나눈 까닭: 홈 집계(#1178)는 커서를 읽기만 한다. 한 port로 두면 읽는 모듈이 커서를 옮기는 표면까지 얻어,
 * 홈을 그리는 중에 확인 처리하는 길이 열린다. 커서를 옮기는 것은 사용자가 결과를 본 뒤 보내는 command 하나뿐이다.
 */
import type { Temporal } from "@eatbid/domain";

/**
 * 커서의 키다. 늘 세션이 해소한 principal과 그 요청의 workspace에서 만든다 — 요청 본문이나 query에서 받은 id로 만들지 않는다.
 * membership 쌍이라 그 사람이 속하지 않은 workspace의 키는 저장 자리에서 FK가 거절한다.
 */
export interface ResultSeenCursorKey {
  readonly workspaceId: bigint;
  readonly principalId: bigint;
}

export interface ResultSeenCursorRecord {
  /** 이 시각까지 발행된 내 결과를 확인했다. 이보다 늦게 발행된 결과가 '새로 나온 결과'다. */
  readonly seenThrough: Temporal.Instant;
  /** 커서가 마지막으로 움직인 서버 시각이다. */
  readonly updatedAt: Temporal.Instant;
}

/** 홈 집계가 읽는 port다. 쓰기 연산을 두지 않는다. */
export interface ResultSeenCursorReader {
  /**
   * 한 번도 확인하지 않은 사람은 `null`이다. 이 null을 "모든 결과가 새로 나옴"으로 볼지, 다른 기준으로 볼지는 읽는 쪽(홈 상황 판정)이
   * 정한다. 여기서 가짜 시각으로 메우면 그 결정이 저장소에 숨는다.
   */
  readCursor(key: ResultSeenCursorKey): Promise<ResultSeenCursorRecord | null>;
}

export interface AdvanceResultSeenCursorInput {
  readonly key: ResultSeenCursorKey;
  /** 이미 서버 시각 이하로 자른 값이다. 자르는 규칙은 use case가 소유한다. */
  readonly seenThrough: Temporal.Instant;
  /** 커서가 움직이면 `updatedAt`에 남길 주입된 Clock의 지금이다. */
  readonly now: Temporal.Instant;
}

export interface ResultSeenCursorStore {
  /**
   * 커서를 `seenThrough`까지 앞으로 옮기고 저장된 커서를 돌려준다. 저장된 커서가 같거나 더 늦으면 바꾸지 않고 그 값을 돌려준다.
   * 같은 키에 동시에 두 번 와도 줄은 하나이고 더 늦은 시각이 남아야 한다 — 읽고 비교한 뒤 쓰면 두 요청이 서로의 값을 덮는다.
   */
  advanceCursor(input: AdvanceResultSeenCursorInput): Promise<ResultSeenCursorRecord>;
}

export class ResultSeenCursorDependencyUnavailable extends Error {
  readonly code = "DEPENDENCY_UNAVAILABLE" as const;

  constructor(cause: unknown) {
    super("Result seen cursor store is unavailable", { cause });
    this.name = "ResultSeenCursorDependencyUnavailable";
  }
}
