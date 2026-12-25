/**
 * @module 책임: 넣을 공고 use case 시험이 함께 쓰는 가짜 port 조립을 소유한다. 목록·값·조건 시험이 같은 조립을 써야 서로 다른 계정을 보지
 * 않는다.
 */
import { bidRate, canonicalDecimal, fixedClock, krw, Temporal } from "@eatbid/domain";
import { EffectRunner } from "../src/platform/effect/effect-runner";
import { createUnitOfWork } from "../src/platform/database/unit-of-work";
import type { ResolvedPrincipal } from "../src/platform/auth/principal-reader";
import type { RegisteredBusinessRecord } from "../src/modules/account/application/account-repository";
import type { RegionPreferenceRecord, RegionPreferenceRepository } from "../src/modules/account/application/region-preference-repository";
import type { RegisteredBusinessReader } from "../src/modules/account/application/registered-business-reader";
import { MARKET_PICK_FIXTURE } from "../src/modules/procurement/domain/__fixtures__/market-position-pick";
import { kstMonth } from "../src/modules/procurement/domain/kst-month";
import { floorRelativeRatio, type MarketRound } from "../src/modules/procurement/domain/market-position-pick";
import { DecideMorningHabitPick } from "../src/modules/procurement/application/decide-morning-habit-pick";
import type { MorningHabitReader } from "../src/modules/procurement/application/morning-habit-reader";
import { DecideMarketPick } from "../src/modules/procurement/application/decide-market-pick";
import { DecideLearnedPick } from "../src/modules/procurement/application/decide-learned-pick";
import type { LearnedPickModelRecord, LearnedPickReader, LearnedPickValues } from "../src/modules/procurement/application/learned-pick-reader";
import { GetMyBidBoard } from "../src/modules/procurement/application/get-my-bid-board";
import { NO_BID_DISPLAY_LEDGER, type BidDisplayLedger } from "../src/modules/procurement/application/bid-display-ledger";
import { EMPTY_ITEM_HISTORY, type BidBoardItemHistory, type BidBoardItemHistoryQuery, type BidBoardItemHistoryReader } from "../src/modules/procurement/application/bid-board-item-history-reader";
import { NO_BID_BOARD_CONDITIONS, type BidBoardConditions } from "../src/modules/procurement/application/bid-board-scope";
import type { BusinessAreaReader, BusinessAreaRecord, BusinessAreaWindow } from "../src/modules/procurement/application/business-area-reader";
import type { MarketRoundReader } from "../src/modules/procurement/application/market-round-reader";
import type { OpenAuctionQuery, OpenAuctionReader, OpenAuctionRecord } from "../src/modules/procurement/application/open-auction-reader";
import type { FirmMarketWindow, OperatorFirmMarketRecord, OperatorFirmReader } from "../src/modules/procurement/application/operator-firm-reader";
import { amountAccessGate, type AmountAccessGate } from "./amount-access.fixture";
import { accountLearnedFirm } from "./learned-firm.fixture";
import { marketRoundsOf, learnedReaderOf } from "./per-firm-readers";
import { valueReads } from "./value-reads.fixture";
import type { DecideAccountValues } from "../src/modules/procurement/shared/value-split/application/decide-account-values";
import { unsplitAccountValues } from "./account-values.fixture";

export const principal = {
  principalId: 4n,
  workspace: { workspaceId: 4n, name: "내 워크스페이스", role: "owner" },
} as unknown as ResolvedPrincipal;

export const rounds: MarketRound[] = [0, 1, 2].flatMap(() => MARKET_PICK_FIXTURE.rounds.map((ratios) => ({
  competitorRatios: ratios.map((ratio) => floorRelativeRatio(canonicalDecimal(ratio, 8))),
})));

export const linked = (supplierPartyId: bigint): RegisteredBusinessRecord => ({
  registeredBusinessId: supplierPartyId,
  businessNumber: "1234567890",
  registeredAt: Temporal.Instant.from("2026-10-10T02:25:00Z"),
  supplier: { kind: "linked", supplierPartyId },
  location: null,
});

export function auction(overrides: Partial<OpenAuctionRecord> & { readonly auctionAttemptId: bigint }): OpenAuctionRecord {
  return {
    organization: { organizationId: 1n, label: "주촌초등학교", type: "school" },
    itemLabel: "육류 , 가금류",
    title: "(주촌초등학교) 2026년 11월 식재료(육류) 구입 소액수의 공고",
    displayBidNo: "G2026-1013",
    soloBidMethod: null,
    changeKind: null,
    floorRate: bidRate(canonicalDecimal("90.000", 3)),
    region: null,
    eligibilityAreas: null,
    termsRevisionId: 9n,
    closesAt: Temporal.Instant.from("2026-10-13T01:00:00Z"),
    baseAmount: krw(canonicalDecimal("10000000.00", 2)),
    bidCount: 52,
    observedAt: Temporal.Instant.from("2026-10-12T14:40:00Z"),
    sourceLastChangedAt: null,
    orgSummary: null,
    ...overrides,
  };
}

export const confirmed: RegionPreferenceRecord = {
  areas: [{ codeValueId: 15653n, code: "15653", scheme: "eat:eligibility-area", label: "경남/김해시" }],
  confirmedAt: Temporal.Instant.from("2026-10-01T00:00:00Z"),
};

export function board(options: {
  readonly preference?: RegionPreferenceRecord;
  readonly auctions?: readonly OpenAuctionRecord[];
  /** 여러 쪽으로 나뉜 목록이다. 쪽 번호를 cursor로 쓴다. 주면 `auctions`를 무시한다. */
  readonly pages?: readonly (readonly OpenAuctionRecord[])[];
  /** 이 cursor로 읽으면 목록이 바뀌어 cursor가 사라졌다고 답한다. */
  readonly goneCursor?: bigint;
  readonly market?: Pick<MarketRoundReader, "findRounds">;
  readonly habit?: MorningHabitReader;
  readonly ledger?: BidDisplayLedger;
  readonly asked?: OpenAuctionQuery[];
  readonly now?: string;
  /** 등록 사업자다. "unreadable"이면 읽는 순간 실패한다 — 둘러보기가 등록 사업장을 읽지 않는지 본다. */
  readonly businesses?: readonly RegisteredBusinessRecord[] | "unreadable";
  /** 운영자가 둘러보는 업체다. 주지 않으면 어느 업체도 없다. */
  readonly firm?: OperatorFirmMarketRecord;
  readonly firmWindows?: FirmMarketWindow[];
  /** 워크스페이스에 학습 맞춤이 켜진 업체다. 주지 않으면 꺼져 있다. */
  readonly learnedValues?: LearnedPickValues;
  /** 학습 값 표에 물은 공고를 모은다. */
  readonly learnedAsked?: (readonly bigint[])[];
  /** 공고 배정 판정이다. 주지 않으면 모든 공고를 이 워크스페이스가 맡았다. */
  readonly access?: AmountAccessGate;
  /** 사업장마다의 지역이다. 주지 않으면 사업장 지역을 읽는 순간 실패한다 — 관심 지역 갈래가 이 port를 부르지 않는지 본다. */
  readonly businessAreas?: readonly BusinessAreaRecord[];
  readonly businessAreaWindows?: BusinessAreaWindow[];
  /** 첫 품목 재료다. 주지 않으면 품목을 아는 투찰이 없다. */
  readonly itemHistory?: BidBoardItemHistory;
  /** 첫 품목 재료를 물은 횟수를 모은다. */
  readonly itemHistoryAsked?: BidBoardItemHistoryQuery[];
  /** 사업장 값 정하기다. 주지 않으면 나누기가 꺼진 서버다. */
  readonly accountValues?: DecideAccountValues;
}) {
  const clock = fixedClock(Temporal.Instant.from(options.now ?? "2026-10-12T14:50:00Z"));
  const pages = options.pages ?? [options.auctions ?? []];
  const reader: OpenAuctionReader = {
    listOpen: async (query) => {
      options.asked?.push(query);
      if (query.cursor !== null && query.cursor === options.goneCursor) return { kind: "cursor-not-found", cursor: query.cursor };
      const index = query.cursor === null ? 0 : Number(query.cursor);
      const auctions = pages[index] ?? [];
      return {
        kind: "page",
        page: {
          auctions,
          nextCursor: index + 1 < pages.length ? BigInt(index + 1) : null,
          sampleCount: auctions.length,
          eligibilityMatchedCount: auctions.length,
          eligibilityUnobservedCount: 0,
          snapshotLineage: null,
          orgSummaryLineage: null,
        },
      };
    },
  };
  const regions = {
    readPreference: async () => {
      if (options.firm !== undefined) throw new Error("둘러보기는 관심 지역을 읽지 않는다");
      return options.preference ?? confirmed;
    },
  } as unknown as RegionPreferenceRepository;
  const businesses: RegisteredBusinessReader = {
    find: async () => ({ kind: "not-found" }),
    list: async () => {
      if (options.businesses === "unreadable") throw new Error("둘러보기는 등록 사업장을 읽지 않는다");
      return options.businesses ?? [linked(101n), linked(102n)];
    },
  };
  const snapshot = createUnitOfWork({ transaction: (work) => work({ execute: async () => [] }) });
  const market = options.market ?? { findRounds: async () => rounds };
  const decide = new DecideMarketPick(snapshot, businesses, marketRoundsOf(market), clock, valueReads());
  const habitReader: MorningHabitReader = options.habit ?? { findMarketRounds: async () => [], findFirmBids: async () => [] };
  const habit = new DecideMorningHabitPick(snapshot, businesses, habitReader, clock);
  const firms: OperatorFirmReader = {
    search: async () => [],
    read: async (supplierPartyId, window) => {
      options.firmWindows?.push(window);
      return options.firm?.supplierPartyId === supplierPartyId ? options.firm : null;
    },
    identify: async () => null,
  };
  const accounts = accountLearnedFirm({
    businesses: options.businesses === "unreadable" ? [] : options.businesses ?? [linked(101n), linked(102n)],
  });
  const learnedReader: LearnedPickReader = {
    read: async (input) => {
      options.learnedAsked?.push(input.auctionAttemptIds);
      return options.learnedValues ?? { valueBuild: null, byAuction: new Map() };
    },
  };
  const learned = new DecideLearnedPick(snapshot, accounts, learnedReaderOf(learnedReader), decide, valueReads());
  const businessAreas: BusinessAreaReader = {
    read: async (_workspaceId, window) => {
      options.businessAreaWindows?.push(window);
      if (options.businessAreas === undefined) throw new Error("관심 지역 갈래는 사업장 지역을 읽지 않는다");
      return options.businessAreas;
    },
  };
  const itemHistory: BidBoardItemHistoryReader = {
    read: async (query) => {
      options.itemHistoryAsked?.push(query);
      return options.itemHistory ?? EMPTY_ITEM_HISTORY;
    },
  };
  return new GetMyBidBoard(
    reader, regions, decide, habit, clock, options.ledger ?? NO_BID_DISPLAY_LEDGER, firms, learned, options.access ?? amountAccessGate(),
    businessAreas, itemHistory, options.accountValues ?? unsplitAccountValues(),
  );
}

export const learnedModel: LearnedPickModelRecord = {
  modelBuildId: 77n,
  sha256: "0123456789abcdef".repeat(4),
  trainedBy: "research-freeze",
  codeVersion: "learned-pick-2026.12.0",
  openedMonth: kstMonth("2026-10"),
  trainingFromMonth: kstMonth("2023-09"),
  trainingThroughMonth: kstMonth("2026-08"),
  validationMonth: kstMonth("2026-09"),
  validationRatioToB0: canonicalDecimal("1.065600", 6),
};

export const learnedValues: LearnedPickValues = {
  valueBuild: { buildId: 900n, computedAt: Temporal.Instant.from("2026-10-12T09:00:00Z") },
  byAuction: new Map([[1n, { kind: "value", multipleTenThousandths: 9956, memoryRounds: 412, model: learnedModel }]]),
};

export function firm(areas: readonly bigint[], supplierPartyId = 101n): OperatorFirmMarketRecord {
  return {
    supplierPartyId,
    supplierLabel: "가나식품",
    businessNumber: "9000000016",
    market: {
      rounds: areas.length === 0 ? 0 : 40,
      areas: areas.map((codeValueId, index) => ({
        area: { codeValueId, code: String(codeValueId), scheme: "eat:eligibility-area", label: null },
        rounds: 40 - index,
      })),
    },
  };
}

export const run = (
  subject: GetMyBidBoard,
  items: BidBoardConditions["itemAtoms"] = null,
  includeMorningHabit = false,
  browsed: bigint | null = null,
  includeLearnedPick = false,
  includeAmountAccess = false,
  areaBasis: "preference" | "business" = "preference",
  includeBusinessValues = false,
) => new EffectRunner().run(subject.execute({
  principal, conditions: { ...NO_BID_BOARD_CONDITIONS, itemAtoms: items }, includeMorningHabit, includeLearnedPick, includeAmountAccess,
  firm: browsed, areaBasis, includeBusinessValues, rereadIds: null, page: null, includeBusinessCells: false, includeFirmCell: false,
}));

/** 값 칸 갈래를 골라 부른다. 둘러보기 업체 칸(#963)과 고객 사업장 칸을 같은 조립에서 맞대 보려고 둔다. */
export const runWith = (
  subject: GetMyBidBoard,
  options: {
    readonly firm?: bigint;
    readonly businessCells?: boolean;
    readonly businessValues?: boolean;
    readonly firmCell?: boolean;
    readonly learnedPick?: boolean;
  },
) => new EffectRunner().run(subject.execute({
  principal,
  conditions: NO_BID_BOARD_CONDITIONS,
  includeMorningHabit: false,
  includeLearnedPick: options.learnedPick ?? false,
  includeAmountAccess: false,
  firm: options.firm ?? null,
  areaBasis: options.businessCells === true ? "business" : "preference",
  includeBusinessValues: options.businessValues ?? false,
  rereadIds: null,
  page: null,
  includeBusinessCells: options.businessCells ?? false,
  includeFirmCell: options.firmCell ?? false,
}));
export const runWithBusinessValues = (subject: GetMyBidBoard) => run(subject, null, false, null, false, false, "preference", true);

export const area = (codeValueId: bigint, label: string) => ({ codeValueId, code: String(codeValueId), scheme: "eat:eligibility-area", label });
export const runByBusiness = (subject: GetMyBidBoard) => run(subject, null, false, null, false, false, "business");
