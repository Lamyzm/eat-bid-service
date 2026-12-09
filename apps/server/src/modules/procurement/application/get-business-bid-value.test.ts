import { describe, expect, test } from "bun:test";
import { bidRate, canonicalDecimal, fixedClock, krw, Temporal } from "@eatbid/domain";

import type { ResolvedPrincipal } from "../../../platform/auth/principal-reader";
import { createUnitOfWork } from "../../../platform/database/unit-of-work";
import { EffectRunner } from "../../../platform/effect/effect-runner";
import {
  RegisteredBusinessForbidden,
  RegisteredBusinessNotFound,
  type RegisteredBusinessRecord,
} from "../../account/application/account-repository";
import type { RegisteredBusinessLookup, RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import { kstMonth } from "../domain/kst-month";
import type { BidDisplayEntry, BidDisplayLedger } from "./bid-display-ledger";
import { DecideLearnedPick } from "./decide-learned-pick";
import { DecideMarketPick } from "./decide-market-pick";
import { GetBusinessBidValue } from "./get-business-bid-value";
import type { LearnedPickReader, LearnedPickValues } from "./learned-pick-reader";
import type { LearnedPickSwitchStore } from "./learned-pick-switch-store";
import type { OpenAuctionQuery, OpenAuctionReader, OpenAuctionRecord } from "./open-auction-reader";
import { amountAccessGate, type AmountAccessGate } from "../../../../fixtures/amount-access.fixture";

const principal = {
  principalId: 4n,
  workspace: { workspaceId: 4n, name: "내 워크스페이스", role: "owner" },
} as unknown as ResolvedPrincipal;

const BID_NO = "E261204-702470-0";

function auction(overrides: Partial<OpenAuctionRecord> = {}): OpenAuctionRecord {
  return {
    auctionAttemptId: 1n,
    organization: { organizationId: 1n, label: "김해수남고등학교", type: "school" },
    itemLabel: "육류",
    title: "(김해수남고등학교) 12월 식재료(육류) 구입",
    displayBidNo: BID_NO,
    soloBidMethod: null,
    changeKind: null,
    floorRate: bidRate(canonicalDecimal("90.000", 3)),
    region: null,
    eligibilityAreas: null,
    termsRevisionId: 9n,
    closesAt: Temporal.Instant.from("2026-12-09T01:00:00Z"),
    baseAmount: krw(canonicalDecimal("10000000.00", 2)),
    bidCount: 12,
    observedAt: Temporal.Instant.from("2026-12-06T00:40:00Z"),
    sourceLastChangedAt: null,
    orgSummary: null,
    ...overrides,
  };
}

const linked = (registeredBusinessId: bigint, supplierPartyId: bigint): RegisteredBusinessRecord => ({
  registeredBusinessId,
  businessNumber: "9000000016",
  registeredAt: Temporal.Instant.from("2026-10-10T02:25:00Z"),
  supplier: { kind: "linked", supplierPartyId },
  location: null,
});

const learnedValues: LearnedPickValues = {
  valueBuild: { buildId: 900n, computedAt: Temporal.Instant.from("2026-12-05T18:00:00Z") },
  byAuction: new Map([[1n, {
    kind: "value",
    multipleTenThousandths: 9913,
    memoryRounds: 412,
    model: {
      modelBuildId: 77n,
      sha256: "0123456789abcdef".repeat(4),
      trainedBy: "research-freeze",
      codeVersion: "learned-pick-2026.12.0",
      openedMonth: kstMonth("2026-12"),
      trainingFromMonth: kstMonth("2023-11"),
      trainingThroughMonth: kstMonth("2026-10"),
      validationMonth: kstMonth("2026-11"),
      validationRatioToB0: canonicalDecimal("1.065600", 6),
    },
  }]]),
};

function subject(options: {
  readonly lookup?: RegisteredBusinessLookup;
  readonly auctions?: readonly OpenAuctionRecord[];
  /** 학습 맞춤이 켜진 업체다. 주지 않으면 꺼져 있다. */
  readonly learnedFirm?: bigint;
  readonly asked?: OpenAuctionQuery[];
  readonly learnedAsked?: (readonly bigint[])[];
  readonly ledger?: BidDisplayEntry[][];
  /** 계정 이용권 판정이다. 주지 않으면 이 계정이 지금 이용권을 가졌다. */
  readonly access?: AmountAccessGate;
  /** 이용권 판정과 장부가 불린 순서를 모은다. */
  readonly events?: string[];
}) {
  const clock = fixedClock(Temporal.Instant.from("2026-12-06T05:00:00Z"));
  const lookup = options.lookup ?? { kind: "found", business: linked(41n, 1946n) };
  const businesses: RegisteredBusinessReader = {
    find: async () => lookup,
    list: async () => lookup.kind === "found" ? [lookup.business] : [],
  };
  const reader: OpenAuctionReader = {
    listOpen: async (query) => {
      options.asked?.push(query);
      const auctions = options.auctions ?? [auction()];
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
  const decide = new DecideMarketPick(snapshot, businesses, { findRounds: async () => [] }, clock);
  const switches: LearnedPickSwitchStore = {
    findEnabled: async (_transaction, workspaceId) => options.learnedFirm === undefined ? null : {
      workspaceId,
      supplierPartyId: options.learnedFirm,
      enabledAt: Temporal.Instant.from("2026-12-04T00:00:00Z"),
      enabledByPrincipalId: 1n,
    },
    listEnabled: async () => [],
    findWorkspaceName: async () => null,
    enable: async () => undefined,
    disable: async () => false,
  };
  const learnedReader: LearnedPickReader = {
    read: async (input) => {
      options.learnedAsked?.push(input.auctionAttemptIds);
      return learnedValues;
    },
  };
  const ledger: BidDisplayLedger = {
    record: async (input) => {
      options.events?.push("ledger");
      options.ledger?.push([...input.entries]);
    },
  };
  const learned = new DecideLearnedPick(snapshot, businesses, switches, learnedReader, decide);
  return new GetBusinessBidValue(snapshot, businesses, reader, learned, clock, ledger, options.access ?? amountAccessGate());
}

const run = (use: GetBusinessBidValue, bidNo = BID_NO) =>
  new EffectRunner().run(use.execute({ principal, registeredBusinessId: 41n, bidNo }));

describe("사업장 하나·eaT 공고 하나 값 use case", () => {
  test("학습 맞춤이 켜진 사업장이면 그 공고의 학습 값을 내고 장부에 학습 방법으로 남긴다", async () => {
    const asked: OpenAuctionQuery[] = [];
    const ledger: BidDisplayEntry[][] = [];
    const record = await run(subject({ learnedFirm: 1946n, asked, ledger }));
    expect(record.state).toBe("evaluated");
    if (record.state !== "evaluated") return;
    // 기초금액 10,000,000원 × 하한율 90% × 배수 0.9913 = 8,921,700원.
    expect(record.value).toMatchObject({
      state: "learned",
      position: { amount: { amount: "8921700.00", currency: "KRW" }, baseRelativeRate: "89.2170" },
    });
    // 열린 공고 전체에서 공고번호로 찾는다. 관심 지역·품목·마감 창으로 좁히지 않는다.
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatchObject({ searchText: BID_NO, eligibilityAreaCodeValueIds: null, itemAtoms: null, closesWithinHours: null });
    expect(ledger).toHaveLength(1);
    expect(ledger[0]?.map((entry) => entry.method)).toEqual(["learned"]);
  });

  test("학습 맞춤이 꺼졌으면 값을 내지 않고 값을 받지 않는 사업장이라고 말한다", async () => {
    const ledger: BidDisplayEntry[][] = [];
    expect((await run(subject({ ledger }))).state).toBe("business-not-enabled");
    expect(ledger).toEqual([]);
  });

  test("학습 업체가 아닌 사업장은 이용권을 확인한 뒤 집 안 조율 칸을 받고 장부에는 남기지 않는다", async () => {
    const ledger: BidDisplayEntry[][] = [];
    const events: string[] = [];
    const access = amountAccessGate({ events });
    const record = await run(subject({ learnedFirm: 1954n, ledger, access, events }));
    // 이 시험의 맞춤 시장은 비어 있어 금액을 고르지 못한다. 사업장 문제가 아니라 공고 사정이라 evaluated로 까닭을 단다.
    expect(record).toMatchObject({
      state: "evaluated",
      value: { state: "not-applicable", reason: "no-value", reasons: ["market-rounds-below-minimum"] },
    });
    expect(events).toEqual(["assign"]);
    expect(ledger).toEqual([]);
    const withheld = amountAccessGate({ withheld: new Map([[1n, "no-seat"]]) });
    expect((await run(subject({ learnedFirm: 1954n, access: withheld }))).state).toBe("business-not-enabled");
  });

  test("등록이 원본 업체로 이어지지 않았으면 결정을 부르지 않고 값을 받지 않는 사업장이다", async () => {
    const learnedAsked: (readonly bigint[])[] = [];
    const unobserved: RegisteredBusinessLookup = {
      kind: "found",
      business: { ...linked(41n, 1946n), supplier: { kind: "unobserved" } },
    };
    expect((await run(subject({ lookup: unobserved, learnedFirm: 1946n, learnedAsked }))).state).toBe("business-not-enabled");
    expect((await run(subject({ lookup: { kind: "evidence-conflict" }, learnedFirm: 1946n, learnedAsked }))).state)
      .toBe("business-not-enabled");
    expect(learnedAsked).toEqual([]);
  });

  test("공고번호가 정확히 같은 열린 공고가 없거나 둘 이상이면 고르지 않는다", async () => {
    const other = auction({ auctionAttemptId: 2n, displayBidNo: "E261204-702470-1" });
    expect(await run(subject({ learnedFirm: 1946n, auctions: [other] }))).toEqual({ state: "auction-not-found" });
    expect(await run(subject({ learnedFirm: 1946n, auctions: [] }))).toEqual({ state: "auction-not-found" });
    const twin = auction({ auctionAttemptId: 3n });
    expect(await run(subject({ learnedFirm: 1946n, auctions: [auction(), twin] }))).toEqual({ state: "auction-not-found" });
  });

  test("하한율 88 공고나 기초금액 미관측 공고는 값 칸이 없다", async () => {
    const learnedAsked: (readonly bigint[])[] = [];
    const eightyEight = await run(subject({ learnedFirm: 1946n, auctions: [auction({ floorRate: bidRate(canonicalDecimal("88.000", 3)) })] }));
    expect(eightyEight).toMatchObject({ state: "evaluated", value: null });
    const noBase = await run(subject({ learnedFirm: 1946n, auctions: [auction({ baseAmount: null })], learnedAsked }));
    expect(noBase).toMatchObject({ state: "evaluated", value: null });
    // 기초금액이 없는 공고는 값 표에 묻지 않는다.
    expect(learnedAsked).toEqual([[]]);
  });

  test("학습 맞춤이 켜졌어도 계정 이용권이 없거나 판정이 실패하면 값도 장부도 없고 값을 받지 않는 사업장으로 말한다", async () => {
    for (const reason of ["no-seat", "unavailable"] as const) {
      const ledger: BidDisplayEntry[][] = [];
      const access = amountAccessGate({ withheld: new Map([[1n, reason]]) });
      expect((await run(subject({ learnedFirm: 1946n, ledger, access }))).state).toBe("business-not-enabled");
      expect(ledger).toEqual([]);
    }
  });

  test("값을 받는 사업장이면 이용권을 확인한 뒤에 값을 장부에 남기고, 학습 맞춤이 꺼진 계정은 이용권을 묻지 않는다", async () => {
    const events: string[] = [];
    const asked: { workspaceId: bigint; auctionAttemptIds: readonly bigint[] }[] = [];
    const access = amountAccessGate({ asked, events });
    await run(subject({ learnedFirm: 1946n, access, events }));
    expect(events).toEqual(["assign", "ledger"]);
    expect(asked).toEqual([{ workspaceId: 4n, auctionAttemptIds: [1n] }]);
    await run(subject({ access }));
    expect(asked).toHaveLength(1);
  });

  test("없는 등록은 NOT_FOUND, 남의 워크스페이스 등록은 FORBIDDEN이고 공고를 찾지 않는다", async () => {
    const asked: OpenAuctionQuery[] = [];
    await expect(run(subject({ lookup: { kind: "not-found" }, asked }))).rejects.toBeInstanceOf(RegisteredBusinessNotFound);
    await expect(run(subject({ lookup: { kind: "forbidden" }, asked }))).rejects.toBeInstanceOf(RegisteredBusinessForbidden);
    expect(asked).toEqual([]);
  });
});
