import { describe, expect, test } from "bun:test";

import { toBusinessBidValueResponse } from "../presentation/http/business-bid-value.presenter";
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
import type { OpenAuctionQuery, OpenAuctionReader, OpenAuctionRecord } from "./open-auction-reader";
import { amountAccessGate, type AmountAccessGate } from "../../../../fixtures/amount-access.fixture";
import { accountLearnedFirm } from "../../../../fixtures/learned-firm.fixture";
import { marketRoundsOf, learnedReaderOf } from "../../../../fixtures/per-firm-readers";
import { valueReads } from "../../../../fixtures/value-reads.fixture";
import { ownAccountValues } from "../../../../fixtures/account-values.fixture";
import type { AccountValueGate } from "../shared/value-split/application/account-value-gate";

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
  readonly asked?: OpenAuctionQuery[];
  /** 참이면 값 표에 그 업체의 값 줄이 없다. */
  readonly noLearnedValue?: boolean;
  readonly learnedAsked?: (readonly bigint[])[];
  readonly ledger?: BidDisplayEntry[][];
  /** 계정 이용권 판정이다. 주지 않으면 이 계정이 지금 이용권을 가졌다. */
  readonly access?: AmountAccessGate;
  /** 이용권 판정과 장부가 불린 순서를 모은다. */
  readonly events?: string[];
  readonly accountValues?: AccountValueGate;
}) {
  const clock = fixedClock(Temporal.Instant.from("2026-12-06T05:00:00Z"));
  const lookup = options.lookup ?? { kind: "found", business: linked(41n, 8001n) };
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
  const decide = new DecideMarketPick(snapshot, businesses, marketRoundsOf({ findRounds: async () => [] }), clock, valueReads());
  const accounts = accountLearnedFirm({ businesses: lookup.kind === "found" ? [lookup.business] : [] });
  const learnedReader: LearnedPickReader = {
    read: async (input) => {
      options.learnedAsked?.push(input.auctionAttemptIds);
      return options.noLearnedValue === true ? { ...learnedValues, byAuction: new Map() } : learnedValues;
    },
  };
  const ledger: BidDisplayLedger = {
    record: async (input) => {
      options.events?.push("ledger");
      options.ledger?.push([...input.entries]);
    },
  };
  const learned = new DecideLearnedPick(snapshot, accounts, learnedReaderOf(learnedReader), decide, valueReads());
  return new GetBusinessBidValue(snapshot, businesses, reader, learned, clock, ledger, options.access ?? amountAccessGate(),
    options.accountValues ?? ownAccountValues(learned));
}

const run = (use: GetBusinessBidValue, bidNo = BID_NO) =>
  new EffectRunner().run(use.execute({ principal, registeredBusinessId: 41n, bidNo }));

describe("사업장 하나·eaT 공고 하나 값 use case", () => {
  test("학습 맞춤 업체 사업장이면 그 공고의 학습 값을 내고 장부에 학습 방법으로 남긴다", async () => {
    const asked: OpenAuctionQuery[] = [];
    const ledger: BidDisplayEntry[][] = [];
    const record = await run(subject({ asked, ledger }));
    expect(record.state).toBe("valued");
    if (record.state !== "valued") return;
    // 기초금액 10,000,000원 × 하한율 90% × 배수 0.9913 = 8,921,700원.
    expect(record.value).toMatchObject({
      kind: "value",
      method: "learned",
      position: { amount: { amount: "8921700.00", currency: "KRW" }, baseRelativeRate: "89.2170" },
    });
    // 열린 공고 전체에서 공고번호로 찾는다. 관심 지역·품목·마감 창으로 좁히지 않는다.
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatchObject({ searchText: BID_NO, eligibilityAreaCodeValueIds: null, itemAtoms: null, closesWithinHours: null });
    expect(ledger).toHaveLength(1);
    expect(ledger[0]?.map((entry) => [entry.method, entry.supplierPartyId])).toEqual([["learned", 8001n]]);
  });

  test("학습 값도 맞춤도 없는 사업장은 넣을 공고와 같은 전국 규칙 값을 받고 장부에 규칙으로 남긴다", async () => {
    // 맞춤 시장이 비어 있어 학습 업체가 물러설 맞춤도 서지 않는다(#533 ②). 기록 적은 업체의 실제 모양이다.
    const ledger: BidDisplayEntry[][] = [];
    const learnedOnly = await run(subject({ ledger, noLearnedValue: true }));
    expect(learnedOnly).toMatchObject({ state: "valued", value: { kind: "value", method: "national-rule" } });
    expect(ledger.flat().map((entry) => [entry.method, entry.supplierPartyId])).toEqual([["national-rule", null]]);
  });

  test("원본 업체로 아직 이어지지 않은 번호도 이용권이 있으면 전국 규칙 값을 받는다", async () => {
    // 기록 없는 새 업체다(#533 ④). 업체 연결 여부로 값을 닫지 않는다 — 규칙은 업체를 보지 않는다.
    const unobserved: RegisteredBusinessLookup = {
      kind: "found",
      business: { ...linked(41n, 8001n), supplier: { kind: "unobserved" } },
    };
    expect(await run(subject({ lookup: unobserved }))).toMatchObject({ state: "valued", value: { kind: "value", method: "national-rule" } });
  });

  test("계정 이용권이 없으면 이용권 없음이고, 판정이 실패하면 이용권 없음이라 말하지 않는다", async () => {
    const ledger: BidDisplayEntry[][] = [];
    const noSeat = amountAccessGate({ withheld: new Map([[1n, "no-seat"]]) });
    expect(await run(subject({ ledger, access: noSeat }))).toMatchObject({ value: { kind: "no-pass" } });
    const failed = amountAccessGate({ withheld: new Map([[1n, "unavailable"]]) });
    expect(await run(subject({ ledger, access: failed }))).toMatchObject({ value: { kind: "not-computed" } });
    expect(ledger.flat()).toEqual([]);
  });

  test("자리 밖 공고는 기다려도 오는 값이 아니라 드리지 않는 값이고 장부에 남기지 않는다(ADR 0156)", async () => {
    const ledger: BidDisplayEntry[][] = [];
    const outOfSeat = amountAccessGate({ withheld: new Map([[1n, "out-of-seat"]]) });
    expect(await run(subject({ ledger, access: outOfSeat }))).toMatchObject({ value: { kind: "not-offered" } });
    // 기초금액이 아직 없어도 `계산 전`이라고 말하지 않는다.
    expect(await run(subject({ ledger, access: outOfSeat, auctions: [auction({ baseAmount: null })] }))).toMatchObject({ value: { kind: "not-offered" } });
    expect(ledger.flat()).toEqual([]);
  });

  test("값 비전송(#1150): 이용권이 없으면 확장 응답 어디에도 앞으로 넣을 값(%·원)이 없다", async () => {
    const valued = await run(subject({}));
    if (valued.state !== "valued" || valued.value.kind !== "value") throw new Error("이용권이 있으면 값이 있어야 한다");
    const leaks = [valued.value.position.amount.amount, valued.value.position.baseRelativeRate];
    const noSeat = amountAccessGate({ withheld: new Map([[1n, "no-seat"]]) });
    const record = await run(subject({ access: noSeat }));
    const includes = [{ businessValue: true, auctionContext: true }, { businessValue: false, auctionContext: false }];
    for (const wire of includes.map((include) => toBusinessBidValueResponse(record, include))) {
      const text = JSON.stringify(wire);
      for (const leak of leaks) expect(text.includes(leak)).toBe(false);
    }
    expect(record).toMatchObject({ value: { kind: "no-pass" } });
  });

  test("공고번호가 정확히 같은 열린 공고가 없거나 둘 이상이면 고르지 않는다", async () => {
    const other = auction({ auctionAttemptId: 2n, displayBidNo: "E261204-702470-1" });
    expect(await run(subject({ auctions: [other] }))).toEqual({ state: "auction-not-found" });
    expect(await run(subject({ auctions: [] }))).toEqual({ state: "auction-not-found" });
    const twin = auction({ auctionAttemptId: 3n });
    expect(await run(subject({ auctions: [auction(), twin] }))).toEqual({ state: "auction-not-found" });
  });

  test("하한율 88 공고는 이용권·기초금액과 상관없이 값을 드리지 않고 장부에 남기지 않는다(ADR 0089 결정 1, #747)", async () => {
    const eightyEight = bidRate(canonicalDecimal("88.000", 3));
    const ledger: BidDisplayEntry[][] = [];
    const granted = await run(subject({ auctions: [auction({ floorRate: eightyEight })], ledger }));
    expect(granted).toMatchObject({ state: "valued", value: { kind: "not-offered" } });
    expect(ledger.flat()).toEqual([]);
    const noPass = await run(subject({
      auctions: [auction({ floorRate: eightyEight })],
      access: amountAccessGate({ withheld: new Map([[1n, "no-seat"]]) }),
    }));
    expect(noPass).toMatchObject({ state: "valued", value: { kind: "not-offered" } });
    const noBase = await run(subject({ auctions: [auction({ floorRate: eightyEight, baseAmount: null })] }));
    expect(noBase).toMatchObject({ state: "valued", value: { kind: "not-offered" } });
  });

  test("기초금액 미관측 공고는 값 표에 묻지 않고 계산 전이다", async () => {
    const learnedAsked: (readonly bigint[])[] = [];
    const noBase = await run(subject({ auctions: [auction({ baseAmount: null })], learnedAsked }));
    expect(noBase).toMatchObject({ state: "valued", value: { kind: "not-computed" } });
    expect(learnedAsked).toEqual([[]]);
  });

  test("이용권을 확인한 뒤에 값을 장부에 남긴다", async () => {
    const events: string[] = [];
    const asked: { workspaceId: bigint; auctionAttemptIds: readonly bigint[] }[] = [];
    await run(subject({ access: amountAccessGate({ asked, events }), events }));
    expect(events).toEqual(["assign", "ledger"]);
    expect(asked).toEqual([{ workspaceId: 4n, auctionAttemptIds: [1n] }]);
  });

  test("없는 등록은 NOT_FOUND, 남의 워크스페이스 등록은 FORBIDDEN이고 공고를 찾지 않는다", async () => {
    const asked: OpenAuctionQuery[] = [];
    await expect(run(subject({ lookup: { kind: "not-found" }, asked }))).rejects.toBeInstanceOf(RegisteredBusinessNotFound);
    await expect(run(subject({ lookup: { kind: "forbidden" }, asked }))).rejects.toBeInstanceOf(RegisteredBusinessForbidden);
    expect(asked).toEqual([]);
  });
});
