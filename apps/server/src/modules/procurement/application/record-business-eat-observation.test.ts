import { describe, expect, test } from "bun:test";
import { canonicalDecimal, fixedClock, krw, Temporal } from "@eatbid/domain";

import type { ResolvedPrincipal } from "../../../platform/auth/principal-reader";
import { createUnitOfWork } from "../../../platform/database/unit-of-work";
import { EffectRunner } from "../../../platform/effect/effect-runner";
import { RegisteredBusinessForbidden, RegisteredBusinessNotFound } from "../../account/application/account-repository";
import type { RegisteredBusinessLookup, RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import type { BusinessEatObservation } from "./business-eat-observation-store";
import type { OpenAuctionReader, OpenAuctionRecord } from "./open-auction-reader";
import { RecordBusinessEatObservation } from "./record-business-eat-observation";

const principal = {
  principalId: 4n,
  workspace: { workspaceId: 4n, name: "내 워크스페이스", role: "owner" },
} as unknown as ResolvedPrincipal;

const BID_NO = "E261202-706533-0";
const NOW = Temporal.Instant.from("2026-12-07T01:00:00Z");

const auction = (auctionAttemptId: bigint, displayBidNo: string) =>
  ({ auctionAttemptId, displayBidNo } as unknown as OpenAuctionRecord);

function subject(options: {
  readonly lookup?: RegisteredBusinessLookup;
  readonly auctions?: readonly OpenAuctionRecord[];
  readonly saved?: BusinessEatObservation[];
  readonly reads?: string[];
  readonly failStore?: boolean;
}) {
  const lookup: RegisteredBusinessLookup = options.lookup ?? {
    kind: "found",
    business: {
      registeredBusinessId: 41n,
      businessNumber: "9000000016",
      registeredAt: Temporal.Instant.from("2026-10-10T02:25:00Z"),
      supplier: { kind: "linked", supplierPartyId: 1946n },
      location: null,
    },
  };
  const businesses: RegisteredBusinessReader = { find: async () => lookup, list: async () => [] };
  const reader: OpenAuctionReader = {
    listOpen: async (query) => {
      options.reads?.push(query.searchText ?? "");
      const auctions = options.auctions ?? [auction(9n, BID_NO)];
      return {
        kind: "page",
        page: {
          auctions, nextCursor: null, sampleCount: auctions.length, eligibilityMatchedCount: auctions.length,
          eligibilityUnobservedCount: 0, snapshotLineage: null, orgSummaryLineage: null,
        },
      };
    },
  };
  const snapshot = createUnitOfWork({ transaction: (work) => work({ execute: async () => [] }) });
  return new RecordBusinessEatObservation(snapshot, businesses, reader, {
    record: async (observation) => {
      if (options.failStore === true) throw new Error("connection refused 127.0.0.1");
      options.saved?.push(observation);
    },
  }, fixedClock(NOW));
}

const run = <A, E>(effect: import("effect").Effect.Effect<A, E>) => new EffectRunner().run(effect);
const amount = krw(canonicalDecimal("3532994.00", 2));

describe("eaT 관측 남기기", () => {
  test("등록 사업장의 열린 공고 하나에 판정과 넣은 금액을 Server 시각으로 남긴다", async () => {
    const saved: BusinessEatObservation[] = [];
    const result = await run(subject({ saved }).execute({
      principal, registeredBusinessId: 41n, bidNo: BID_NO, ability: { able: true }, submittedAmount: amount,
    }));
    expect(result).toEqual({ state: "recorded" });
    expect(saved).toEqual([{
      workspaceId: 4n,
      registeredBusinessId: 41n,
      auctionAttemptId: 9n,
      ability: { able: true },
      submittedAmount: amount,
      observedAt: NOW,
    }]);
  });

  test("공고번호가 정확히 하나로 이어지지 않으면 남기지 않는다", async () => {
    const saved: BusinessEatObservation[] = [];
    // 검색은 부분일치라 다른 번호가 섞여 온다. 정확히 같은 번호가 없거나 둘이면 남기지 않는다.
    const none = await run(subject({ saved, auctions: [auction(9n, `${BID_NO}9`)] }).execute({
      principal, registeredBusinessId: 41n, bidNo: BID_NO, ability: { able: true }, submittedAmount: null,
    }));
    const twice = await run(subject({ saved, auctions: [auction(9n, BID_NO), auction(10n, BID_NO)] }).execute({
      principal, registeredBusinessId: 41n, bidNo: BID_NO, ability: { able: true }, submittedAmount: null,
    }));
    expect(none).toEqual({ state: "auction-not-found" });
    expect(twice).toEqual({ state: "auction-not-found" });
    expect(saved).toEqual([]);
  });

  test("남의 사업장이나 없는 등록이면 공고를 읽지 않고 실패한다", async () => {
    const reads: string[] = [];
    const input = { principal, registeredBusinessId: 41n, bidNo: BID_NO, ability: { able: true } as const, submittedAmount: null };
    const failed = (lookup: RegisteredBusinessLookup) =>
      run(subject({ reads, lookup }).execute(input)).then(() => null, (error: unknown) => error);
    expect(await failed({ kind: "forbidden" })).toBeInstanceOf(RegisteredBusinessForbidden);
    expect(await failed({ kind: "not-found" })).toBeInstanceOf(RegisteredBusinessNotFound);
    expect(reads).toEqual([]);
  });

  test("원본 업체 대조가 어긋난 등록도 그 워크스페이스의 등록이라 남긴다", async () => {
    const saved: BusinessEatObservation[] = [];
    const result = await run(subject({ saved, lookup: { kind: "evidence-conflict" } }).execute({
      principal, registeredBusinessId: 41n, bidNo: BID_NO, ability: { able: false, reason: "입찰 참여 대상이 아닙니다." }, submittedAmount: null,
    }));
    expect(result).toEqual({ state: "recorded" });
    expect(saved.map((row) => row.ability)).toEqual([{ able: false, reason: "입찰 참여 대상이 아닙니다." }]);
  });

  test("저장에 실패하면 삼키지 않고 의존성 실패로 알린다", async () => {
    const failure = await run(subject({ failStore: true }).execute({
      principal, registeredBusinessId: 41n, bidNo: BID_NO, ability: { able: true }, submittedAmount: null,
    })).then(() => null, (error: unknown) => error);
    expect((failure as Error).name).toBe("ProcurementDependencyUnavailable");
  });
});
