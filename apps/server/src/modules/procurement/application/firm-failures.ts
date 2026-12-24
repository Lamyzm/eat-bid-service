/**
 * @module 책임: 업체 상세·업체 찾기 use case가 함께 쓰는 실패 어휘(없는 업체·잘못된 입력·낡은 커서·검색 한도)와 이용권 판정 port, 결과 꼴을
 * 소유한다(#936).
 */
import { Effect } from "effect";

import { ProcurementDependencyUnavailable } from "./failures";

export class FirmNotFound extends Error {
  readonly code = "FIRM_NOT_FOUND" as const;
  constructor(readonly supplierPartyId: bigint) {
    super(`Supplier party ${supplierPartyId.toString()} was not found`);
    this.name = "FirmNotFound";
  }
}

/** 요청이 가리킨 커서·낙찰 방식이 이 범위에 없다. 400이다. */
export class FirmQueryInvalid extends Error {
  readonly code = "FIRM_QUERY_INVALID" as const;
  constructor(readonly reason: "cursor-missing" | "cursor-without-build" | "award-method-unknown") {
    super(`Firm query is invalid: ${reason}`);
    this.name = "FirmQueryInvalid";
  }
}

/**
 * 커서를 만든 build가 바뀌었거나, 그 뒤에 수집한 결과로 커서의 공고가 범위에서 빠졌을 수 있다. 처음 쪽부터 다시 읽게 409로 닫는다(ADR 0099 결정 5, ADR 0141 결정 7).
 */
export class FirmCursorStale extends Error {
  readonly code = "FIRM_CURSOR_STALE" as const;
  constructor() {
    super("Firm cursor is stale");
    this.name = "FirmCursorStale";
  }
}

/** 오늘(KST) 업체 검색 횟수를 다 썼다. 429다. */
export class FirmSearchQuotaExceeded extends Error {
  readonly code = "FIRM_SEARCH_QUOTA" as const;
  constructor(readonly dayKst: string, readonly limit: number) {
    super(`Firm search quota ${limit.toString()} reached on ${dayKst}`);
    this.name = "FirmSearchQuotaExceeded";
  }
}

export type FirmFailure = FirmNotFound | FirmQueryInvalid | FirmCursorStale | FirmSearchQuotaExceeded | ProcurementDependencyUnavailable;

/**
 * 계정 이용권 판정이다. 업체 조회는 이용권이 있는 계정에만 연다(ADR 0099 결정 6). 읽지 못하면 던진다 — 모르는 것을 받을 수 있다고 추측하지
 * 않고(AGENTS 3), 이용권 없음과도 섞지 않아 503으로 닫힌다.
 */
export interface FirmPassCheck {
  holdsPass(workspaceId: bigint): Promise<boolean>;
}

export type Gated<Value> = { readonly kind: "no-pass" } | { readonly kind: "ready"; readonly value: Value };

/** 업체 실패는 그대로 두고 나머지는 의존성 실패로 닫는다 — 예상하지 못한 읽기 실패가 빈 결과처럼 보이지 않게 한다. */
export function attemptFirm<Value>(read: () => Promise<Value>): Effect.Effect<Value, FirmFailure> {
  return Effect.tryPromise({
    try: read,
    catch: (cause) => cause instanceof FirmNotFound || cause instanceof FirmQueryInvalid || cause instanceof FirmCursorStale
      || cause instanceof FirmSearchQuotaExceeded
      ? cause
      : new ProcurementDependencyUnavailable(cause),
  });
}

