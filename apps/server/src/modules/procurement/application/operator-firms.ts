/**
 * @module 책임: 운영자의 업체 검색·최근 본 업체 목록·고른 업체 남기기 use case와 검색어 해석, 둘러보기 창, 없는 업체 실패를
 * 소유한다(#251).
 */
import { maxOperatorFirmCandidates, maxOperatorRecentFirms } from "@eatbid/contracts";
import type { BidRate, Clock } from "@eatbid/domain";
import { Effect } from "effect";

import { MARKET_POSITION_PICK } from "../domain/market-position-pick-table";
import { marketPickOpenedRange, type MarketPickWindow } from "./decide-market-pick";
import { ProcurementDependencyUnavailable } from "./failures";
import type { FirmMarketWindow, FirmSearchTerm, OperatorFirmCandidateRecord, OperatorFirmReader } from "./operator-firm-reader";
import type { OperatorRecentFirmRecord, OperatorRecentFirmStore } from "./operator-recent-firm-store";

/** 이름 검색이 업체마다 최근 이름을 찾아 거슬러 오르는 기간이다(2026-12-05 운영 측정: 12개월 창 이름 검색 75~110ms). */
const LABEL_LOOKBACK_HOURS = 24 * 365;
/** 사업자번호로 보는 최소 숫자 수다. 두 자리 앞부분은 업체가 수천이라 후보가 뜻이 없다. */
const MIN_BUSINESS_NUMBER_DIGITS = 3;
const MIN_NAME_LENGTH = 2;

export class OperatorFirmNotFound extends Error {
  constructor(readonly supplierPartyId: bigint) {
    super(`Supplier party ${supplierPartyId} was not found`);
    this.name = "OperatorFirmNotFound";
  }
}

/**
 * 하이픈·공백을 걷고 숫자만 남으면 사업자번호 앞부분이고, 아니면 업체명 일부다. 너무 짧은 검색어는 null이다 — 후보가 수천인
 * 검색은 답이 아니라 소음이다.
 */
export function firmSearchTermOf(raw: string): FirmSearchTerm | null {
  const text = raw.trim();
  const digits = text.replace(/[\s‐-―-]/gu, "");
  if (/^[0-9]+$/u.test(digits)) {
    return digits.length >= MIN_BUSINESS_NUMBER_DIGITS && digits.length <= 10 ? { kind: "business-number", digits } : null;
  }
  return text.length >= MIN_NAME_LENGTH ? { kind: "name", text } : null;
}

/** 이번 달 맞춤과 같은 창의 하한 90 공고다. */
export function firmMarketWindowOf(window: MarketPickWindow): FirmMarketWindow {
  return { floorRate: MARKET_POSITION_PICK.floorRate as BidRate, ...marketPickOpenedRange(window) };
}

function unavailable(cause: unknown): ProcurementDependencyUnavailable {
  return new ProcurementDependencyUnavailable(cause);
}

export class SearchOperatorFirms {
  constructor(private readonly reader: OperatorFirmReader, private readonly clock: Clock) {}

  execute(input: { readonly q: string }): Effect.Effect<readonly OperatorFirmCandidateRecord[], ProcurementDependencyUnavailable> {
    return Effect.tryPromise({ try: () => this.search(input.q), catch: unavailable });
  }

  private async search(q: string): Promise<readonly OperatorFirmCandidateRecord[]> {
    const term = firmSearchTermOf(q);
    if (term === null) return [];
    return await this.reader.search({
      term,
      labelSince: this.clock.now().subtract({ hours: LABEL_LOOKBACK_HOURS }),
      limit: maxOperatorFirmCandidates,
    });
  }
}

export class ListOperatorRecentFirms {
  constructor(private readonly store: OperatorRecentFirmStore) {}

  execute(input: { readonly principalId: bigint }): Effect.Effect<readonly OperatorRecentFirmRecord[], ProcurementDependencyUnavailable> {
    return Effect.tryPromise({ try: () => this.store.list(input.principalId, maxOperatorRecentFirms), catch: unavailable });
  }
}

/** 고를 때마다 시각만 바꾼다. 칩이 열 개를 넘으면 오래 안 본 업체가 빠진다. */
export class RecordOperatorRecentFirm {
  constructor(private readonly store: OperatorRecentFirmStore, private readonly clock: Clock) {}

  execute(input: {
    readonly principalId: bigint;
    readonly supplierPartyId: bigint;
  }): Effect.Effect<readonly OperatorRecentFirmRecord[], ProcurementDependencyUnavailable | OperatorFirmNotFound> {
    const recorded = Effect.tryPromise({
      try: () => this.store.record({ ...input, viewedAt: this.clock.now(), keep: maxOperatorRecentFirms }),
      catch: unavailable,
    });
    const listed = Effect.tryPromise({ try: () => this.store.list(input.principalId, maxOperatorRecentFirms), catch: unavailable });
    return recorded.pipe(Effect.flatMap(
      (outcome): Effect.Effect<readonly OperatorRecentFirmRecord[], ProcurementDependencyUnavailable | OperatorFirmNotFound> =>
        outcome === "firm-not-found" ? Effect.fail(new OperatorFirmNotFound(input.supplierPartyId)) : listed,
    ));
  }
}
