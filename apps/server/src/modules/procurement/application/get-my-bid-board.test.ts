import { describe, expect, test } from "bun:test";
import { bidRate, canonicalDecimal, fixedClock, krw, Temporal } from "@eatbid/domain";
import { EffectRunner } from "../../../platform/effect/effect-runner";
import { createUnitOfWork } from "../../../platform/database/unit-of-work";
import type { ResolvedPrincipal } from "../../../platform/auth/principal-reader";
import type { RegisteredBusinessRecord } from "../../account/application/account-repository";
import type { RegionPreferenceRecord, RegionPreferenceRepository } from "../../account/application/region-preference-repository";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import { MARKET_PICK_FIXTURE } from "../domain/__fixtures__/market-position-pick";
import { kstMonth } from "../domain/kst-month";
import { floorRelativeRatio, type MarketRound } from "../domain/market-position-pick";
import { DecideMorningHabitPick } from "./decide-morning-habit-pick";
import type { MorningHabitReader } from "./morning-habit-reader";
import { DecideMarketPick } from "./decide-market-pick";
import { DecideLearnedPick } from "./decide-learned-pick";
import type { LearnedPickModelRecord, LearnedPickReader, LearnedPickValues } from "./learned-pick-reader";
import { GetMyBidBoard } from "./get-my-bid-board";
import { NO_BID_DISPLAY_LEDGER, QuietBidDisplayLedger, type BidDisplayLedger } from "./bid-display-ledger";
import type { BusinessAreaReader, BusinessAreaRecord, BusinessAreaWindow } from "./business-area-reader";
import type { MarketRoundReader } from "./market-round-reader";
import type { OpenAuctionQuery, OpenAuctionReader, OpenAuctionRecord } from "./open-auction-reader";
import type { FirmMarketWindow, OperatorFirmMarketRecord, OperatorFirmReader } from "./operator-firm-reader";
import { OperatorFirmNotFound } from "./operator-firms";
import { amountAccessGate, type AmountAccessGate } from "../../../../fixtures/amount-access.fixture";
import { accountLearnedFirm } from "../../../../fixtures/learned-firm.fixture";

const principal = {
  principalId: 4n,
  workspace: { workspaceId: 4n, name: "내 워크스페이스", role: "owner" },
} as unknown as ResolvedPrincipal;

const rounds: MarketRound[] = [0, 1, 2].flatMap(() => MARKET_PICK_FIXTURE.rounds.map((ratios) => ({
  competitorRatios: ratios.map((ratio) => floorRelativeRatio(canonicalDecimal(ratio, 8))),
})));

const linked = (supplierPartyId: bigint): RegisteredBusinessRecord => ({
  registeredBusinessId: supplierPartyId,
  businessNumber: "1234567890",
  registeredAt: Temporal.Instant.from("2026-10-10T02:25:00Z"),
  supplier: { kind: "linked", supplierPartyId },
  location: null,
});

function auction(overrides: Partial<OpenAuctionRecord> & { readonly auctionAttemptId: bigint }): OpenAuctionRecord {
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

const confirmed: RegionPreferenceRecord = {
  areas: [{ codeValueId: 15653n, code: "15653", scheme: "eat:eligibility-area", label: "경남/김해시" }],
  confirmedAt: Temporal.Instant.from("2026-10-01T00:00:00Z"),
};

function board(options: {
  readonly preference?: RegionPreferenceRecord;
  readonly auctions?: readonly OpenAuctionRecord[];
  /** 여러 쪽으로 나뉜 목록이다. 쪽 번호를 cursor로 쓴다. 주면 `auctions`를 무시한다. */
  readonly pages?: readonly (readonly OpenAuctionRecord[])[];
  readonly market?: MarketRoundReader;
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
  readonly learnedFirm?: bigint;
  readonly learnedValues?: LearnedPickValues;
  /** 학습 값 표에 물은 공고를 모은다. */
  readonly learnedAsked?: (readonly bigint[])[];
  /** 공고 배정 판정이다. 주지 않으면 모든 공고를 이 워크스페이스가 맡았다. */
  readonly access?: AmountAccessGate;
  /** 사업장마다의 지역이다. 주지 않으면 사업장 지역을 읽는 순간 실패한다 — 관심 지역 갈래가 이 port를 부르지 않는지 본다. */
  readonly businessAreas?: readonly BusinessAreaRecord[];
  readonly businessAreaWindows?: BusinessAreaWindow[];
}) {
  const clock = fixedClock(Temporal.Instant.from(options.now ?? "2026-10-12T14:50:00Z"));
  const pages = options.pages ?? [options.auctions ?? []];
  const reader: OpenAuctionReader = {
    listOpen: async (query) => {
      options.asked?.push(query);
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
  const decide = new DecideMarketPick(snapshot, businesses, market, clock);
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
    learnedFirm: options.learnedFirm ?? null,
  });
  const learnedReader: LearnedPickReader = {
    read: async (input) => {
      options.learnedAsked?.push(input.auctionAttemptIds);
      return options.learnedValues ?? { valueBuild: null, byAuction: new Map() };
    },
  };
  const learned = new DecideLearnedPick(snapshot, accounts, learnedReader, decide);
  const businessAreas: BusinessAreaReader = {
    read: async (_workspaceId, window) => {
      options.businessAreaWindows?.push(window);
      if (options.businessAreas === undefined) throw new Error("관심 지역 갈래는 사업장 지역을 읽지 않는다");
      return options.businessAreas;
    },
  };
  return new GetMyBidBoard(
    reader, regions, decide, habit, clock, options.ledger ?? NO_BID_DISPLAY_LEDGER, firms, learned, options.access ?? amountAccessGate(),
    businessAreas,
  );
}

const learnedModel: LearnedPickModelRecord = {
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

const learnedValues: LearnedPickValues = {
  valueBuild: { buildId: 900n, computedAt: Temporal.Instant.from("2026-10-12T09:00:00Z") },
  byAuction: new Map([[1n, { kind: "value", multipleTenThousandths: 9956, memoryRounds: 412, model: learnedModel }]]),
};

function firm(areas: readonly bigint[], supplierPartyId = 101n): OperatorFirmMarketRecord {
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

const run = (
  subject: GetMyBidBoard,
  items: Parameters<GetMyBidBoard["execute"]>[0]["itemAtoms"] = null,
  includeMorningHabit = false,
  browsed: bigint | null = null,
  includeLearnedPick = false,
  includeAmountAccess = false,
  areaBasis: "preference" | "business" = "preference",
  includeBusinessValues = false,
) => new EffectRunner().run(subject.execute({
  principal, itemAtoms: items, includeUnknownItem: false, includeMorningHabit, includeLearnedPick, includeAmountAccess, firm: browsed,
  areaBasis, includeBusinessValues,
}));
const runWithBusinessValues = (subject: GetMyBidBoard) => run(subject, null, false, null, false, false, "preference", true);

const area = (codeValueId: bigint, label: string) => ({ codeValueId, code: String(codeValueId), scheme: "eat:eligibility-area", label });
const runByBusiness = (subject: GetMyBidBoard) => run(subject, null, false, null, false, false, "business");

describe("넣을 공고를 사업장 지역으로 고르기(#419)", () => {
  test("관심 지역을 정하지 않은 계정도 김해시 제한을 받은 사업장이면 김해시 코드 하나로만 공고를 묻는다 — 경남 전체를 끼워 넣지 않는다", async () => {
    const asked: OpenAuctionQuery[] = [];
    const subject = board({
      preference: { areas: [], confirmedAt: null },
      asked,
      auctions: [auction({ auctionAttemptId: 1n })],
      businessAreas: [{ registeredBusinessId: 101n, source: "past-bids", areas: [area(15653n, "경남/김해시")] }],
    });
    const result = await runByBusiness(subject);
    expect(result.state).toBe("confirmed");
    expect(asked.map((query) => query.eligibilityAreaCodeValueIds)).toEqual([[15653n]]);
    if (result.state !== "confirmed") throw new Error("confirmed가 아니다");
    expect(result.rows).toHaveLength(1);
    expect(result.businessAreas).toEqual([{ registeredBusinessId: 101n, source: "past-bids", areas: [area(15653n, "경남/김해시")] }]);
  });

  test("사업장이 여럿이면 지역 코드를 겹침 없이 합치고, 운영자가 정한 지역도 그대로 쓴다", async () => {
    const asked: OpenAuctionQuery[] = [];
    await runByBusiness(board({
      asked,
      businessAreas: [
        { registeredBusinessId: 101n, source: "past-bids", areas: [area(15653n, "경남/김해시"), area(15000n, "경남/전체")] },
        { registeredBusinessId: 102n, source: "operator", areas: [area(15653n, "경남/김해시"), area(15110n, "경남/양산시")] },
        { registeredBusinessId: 103n, source: "unset", areas: [] },
      ],
    }));
    expect(asked.map((query) => query.eligibilityAreaCodeValueIds)).toEqual([[15653n, 15000n, 15110n]]);
  });

  test("지역을 하나도 정하지 못한 계정은 목록을 읽지 않고 빈 목록을 낸다 — 빈 지역은 지역 미관측 공고만 고르기 때문이다", async () => {
    const asked: OpenAuctionQuery[] = [];
    const result = await runByBusiness(board({
      asked,
      auctions: [auction({ auctionAttemptId: 1n })],
      businessAreas: [{ registeredBusinessId: 101n, source: "unset", areas: [] }],
    }));
    expect(asked).toHaveLength(0);
    expect(result).toMatchObject({ state: "confirmed", rows: [], truncated: false });
  });

  test("지난 투찰은 KST 달력으로 열두 달 전부터 요청 시각까지 센다", async () => {
    const windows: BusinessAreaWindow[] = [];
    await runByBusiness(board({ now: "2026-12-09T05:00:00Z", businessAreas: [], businessAreaWindows: windows }));
    expect(windows).toEqual([{
      openedFrom: Temporal.Instant.from("2025-12-09T05:00:00Z"),
      openedBefore: Temporal.Instant.from("2026-12-09T05:00:00Z"),
    }]);
  });
});

describe("오늘 투찰 한 장 use case", () => {
  test("관심 지역을 확인하지 않았으면 공고를 읽지 않고 unconfirmed로 답한다", async () => {
    const asked: OpenAuctionQuery[] = [];
    const result = await run(board({ preference: { areas: [], confirmedAt: null }, asked }));
    expect(result.state).toBe("unconfirmed");
    expect(asked).toHaveLength(0);
  });

  test("KST 23:50에 부르면 30일 뒤 0시 전 마감까지 고른다 — 남은 696시간 10분을 올림해 697시간을 묻는다", async () => {
    const asked: OpenAuctionQuery[] = [];
    const result = await run(board({ asked }), ["육류", "가금류"]);
    if (result.state !== "confirmed") throw new Error("확인된 지역이어야 한다");
    expect(asked[0]!.closesWithinHours).toBe(697);
    expect(asked[0]!.eligibilityAreaCodeValueIds).toEqual([15653n]);
    expect(asked[0]!.itemAtoms).toEqual(["육류", "가금류"]);
    expect(asked[0]!.limit).toBe(200);
    expect(result.closesBeforeDate).toBe("2026-11-11");
  });

  test("하한율 90·88 공고만 남기고, 모레 이후 마감도 남기되 30일 뒤 0시 이후 마감과 마감 미관측 공고는 뺀다", async () => {
    const result = await run(board({
      auctions: [
        auction({ auctionAttemptId: 1n }),
        auction({ auctionAttemptId: 2n, floorRate: bidRate(canonicalDecimal("88.000", 3)) }),
        auction({ auctionAttemptId: 3n, floorRate: bidRate(canonicalDecimal("87.500", 3)) }),
        auction({ auctionAttemptId: 4n, closesAt: Temporal.Instant.from("2026-11-10T15:00:00Z") }),
        auction({ auctionAttemptId: 5n, closesAt: null }),
        auction({ auctionAttemptId: 6n, closesAt: Temporal.Instant.from("2026-10-16T01:00:00Z") }),
      ],
    }));
    if (result.state !== "confirmed") throw new Error("확인된 지역이어야 한다");
    expect(result.rows.map((row) => row.auction.auctionAttemptId)).toEqual([1n, 2n, 6n]);
  });

  test("하한율 90 공고는 맞춤 두 장·한 장·예비 셋과 전국 공식을 함께 내고, 88 공고는 맞춤 밖이다", async () => {
    const result = await run(board({
      auctions: [auction({ auctionAttemptId: 1n }), auction({ auctionAttemptId: 2n, floorRate: bidRate(canonicalDecimal("88.000", 3)) })],
    }));
    if (result.state !== "confirmed") throw new Error("확인된 지역이어야 한다");
    const [ninety, eightyEight] = result.rows;
    if (ninety?.market?.result.state !== "applicable") throw new Error("맞춤이 나와야 한다");
    expect(ninety.market.result.positions.map((position) => position.amount.amount)).toEqual<string[]>(["8940600.00", "8964000.00"]);
    expect(ninety.market.spares.map((spare) => spare.order)).toEqual([3, 4, 5]);
    expect(ninety.rule?.state).toBe("applicable");
    expect(eightyEight?.market?.result).toEqual({ state: "not-applicable", reasons: ["floor-rate-outside-market-pick"], marketRounds: null });
    expect(result.decision.kind).toBe("picked");
  });

  test("하한율이 아직 관측되지 않은 공고도 행으로 남기고 두 방법 모두 하한율 미확인이라고 말한다", async () => {
    // 하한율은 상세 수집에서만 온다. 상세 수집이 밀린 날 행을 빼면 바로 그 공고들이 흔적 없이 사라진다.
    const result = await run(board({ auctions: [auction({ auctionAttemptId: 1n, floorRate: null })] }));
    if (result.state !== "confirmed") throw new Error("확인된 지역이어야 한다");
    expect(result.rows.map((row) => row.auction.auctionAttemptId)).toEqual([1n]);
    expect(result.rows[0]!.rule).toMatchObject({ state: "not-applicable", reasons: ["floor-rate-unobserved"] });
    expect(result.rows[0]!.market?.result).toMatchObject({ state: "not-applicable", reasons: ["floor-rate-unobserved"] });
  });

  test("목록이 한 쪽을 넘으면 다음 쪽을 끝까지 따라 읽고 잘리지 않았다고 말한다", async () => {
    const asked: OpenAuctionQuery[] = [];
    const result = await run(board({
      asked,
      pages: [[auction({ auctionAttemptId: 1n })], [auction({ auctionAttemptId: 2n })], [auction({ auctionAttemptId: 3n })]],
    }));
    if (result.state !== "confirmed") throw new Error("확인된 지역이어야 한다");
    expect(asked.map((query) => query.cursor)).toEqual([null, 1n, 2n]);
    expect(result.rows.map((row) => row.auction.auctionAttemptId)).toEqual([1n, 2n, 3n]);
    expect(result.truncated).toBe(false);
  });

  test("다섯 쪽을 읽고도 남으면 거기서 멈추고 잘렸다고 말한다", async () => {
    // 성수기 이틀·넓은 관심 지역이 겹치면 늦게 마감하는 공고부터 빠진다. 빠졌다는 사실은 화면이 말해야 한다.
    const asked: OpenAuctionQuery[] = [];
    const pages = Array.from({ length: 7 }, (_, index) => [auction({ auctionAttemptId: BigInt(index + 1) })]);
    const result = await run(board({ asked, pages }));
    if (result.state !== "confirmed") throw new Error("확인된 지역이어야 한다");
    expect(asked).toHaveLength(5);
    expect(result.rows).toHaveLength(5);
    expect(result.truncated).toBe(true);
  });

  test("기초금액이 없는 공고는 행을 남기고 두 방법을 null로 둔다", async () => {
    const result = await run(board({ auctions: [auction({ auctionAttemptId: 1n, baseAmount: null })] }));
    if (result.state !== "confirmed") throw new Error("확인된 지역이어야 한다");
    expect(result.rows[0]).toMatchObject({ rule: null, market: null });
  });

  test("맞춤 시장 조회가 실패해도 전국 공식 금액은 그대로 내고 맞춤 칸만 계산하지 못했다고 한다", async () => {
    const broken: MarketRoundReader = { findRounds: async () => { throw new Error("private connection failure"); } };
    const result = await run(board({ auctions: [auction({ auctionAttemptId: 1n })], market: broken }));
    if (result.state !== "confirmed") throw new Error("확인된 지역이어야 한다");
    expect(result.rows[0]!.market?.result).toEqual({ state: "not-applicable", reasons: ["market-data-unavailable"], marketRounds: null });
    expect(result.rows[0]!.market?.spares).toEqual([]);
    expect(result.rows[0]!.rule?.state).toBe("applicable");
  });
});

describe("오늘 투찰 아침 갱신", () => {
  test("요청하지 않으면 결정과 행의 아침 갱신 칸이 모두 비어 있다", async () => {
    const record = await run(board({ auctions: [auction({ auctionAttemptId: 1n })] }));
    if (record.state !== "confirmed") throw new Error("확인된 관심 지역이어야 한다");
    expect(record.habit).toBeNull();
    expect(record.rows.map((row) => row.morningHabit)).toEqual([null]);
  });

  test("요청하면 결정을 한 번 내리고 행마다 공고 금액으로 바꾼다", async () => {
    let read = 0;
    const habit: MorningHabitReader = { findMarketRounds: async () => { read += 1; return []; }, findFirmBids: async () => [] };
    const record = await run(board({ auctions: [auction({ auctionAttemptId: 1n }), auction({ auctionAttemptId: 2n })], habit }), null, true);
    if (record.state !== "confirmed") throw new Error("확인된 관심 지역이어야 한다");
    expect(read).toBe(1);
    expect(record.habit?.kind).toBe("not-applicable");
    expect(record.rows.map((row) => row.morningHabit?.state)).toEqual(["not-applicable", "not-applicable"]);
  });
});

describe("오늘 투찰 화면 장부", () => {
  test("화면에 금액을 보인 하한율 90 행만 장부에 남기고, 금액 없이 직접 판단만 다는 88 행은 남기지 않는다", async () => {
    const recorded: Parameters<BidDisplayLedger["record"]>[0][] = [];
    const ledger: BidDisplayLedger = { record: async (input) => { recorded.push(input); } };
    await run(board({
      auctions: [auction({ auctionAttemptId: 1n }), auction({ auctionAttemptId: 2n, floorRate: bidRate(canonicalDecimal("88.000", 3)) })],
      ledger,
    }));
    expect(recorded).toHaveLength(1);
    const entries = recorded[0]!.entries;
    expect(recorded[0]!.workspaceId).toBe(4n);
    expect(entries.map((entry) => [entry.auctionAttemptId, entry.method])).toEqual([[1n, "market-pick"], [1n, "national-rule"]]);
    const market = entries.find((entry) => entry.method === "market-pick")!;
    // 화면의 기초금액 대비 % 그대로다. 사정률은 이 값을 하한율로 나눈 것이다(ADR 0066).
    expect(market.baseRelativeRates).toEqual<string[]>(["89.4060", "89.6400"]);
    expect(market.floorRate).toBe<string>("90.000");
    expect(market.basisPeriod).toMatch(/^\d{4}-\d{2}~\d{4}-\d{2}$/);
    expect(entries.find((entry) => entry.method === "national-rule")?.singleBaseRelativeRate).toBeNull();
    // 계정 전체에 보인 값이라 업체 열이 비어 있다(ADR 0089 결정 5).
    expect(entries.map((entry) => entry.supplierPartyId)).toEqual([null, null]);
  });

  test("장부가 실패해도 오늘 투찰 응답은 그대로 나간다", async () => {
    const failures: unknown[] = [];
    const ledger = new QuietBidDisplayLedger({ record: async () => { throw new Error("장부 표가 없다"); } }, (error) => failures.push(error));
    const record = await run(board({ auctions: [auction({ auctionAttemptId: 1n })], ledger }));
    expect(record.state).toBe("confirmed");
    expect(failures).toHaveLength(1);
  });
});

describe("오늘 투찰 공고 배정", () => {
  test("맡지 않은 공고는 줄을 남기되 금액 칸을 모두 비우고, 맡은 공고에만 금액을 싣는다", async () => {
    const asked: { workspaceId: bigint; auctionAttemptIds: readonly bigint[] }[] = [];
    const record = await run(board({
      auctions: [
        auction({ auctionAttemptId: 1n }),
        auction({ auctionAttemptId: 2n }),
        auction({ auctionAttemptId: 3n, baseAmount: null }),
      ],
      learnedFirm: 101n,
      learnedValues,
      access: amountAccessGate({ withheld: new Map([[2n, "other-workspace"]]), asked }),
    }), null, true, null, true);
    if (record.state !== "confirmed") throw new Error("관심 지역을 확인한 화면이어야 한다");
    // 기초금액이 없는 공고는 금액을 만들 수 없어 배정을 묻지 않는다.
    expect(asked).toEqual([{ workspaceId: 4n, auctionAttemptIds: [1n, 2n] }]);
    const [granted, withheld, unknownBase] = record.rows;
    expect(granted!.rule).not.toBeNull();
    expect(granted!.market).not.toBeNull();
    expect(granted!.morningHabit).not.toBeNull();
    expect(granted!.amountAccess).toEqual({ kind: "granted" });
    expect(withheld!.auction.auctionAttemptId).toBe(2n);
    expect([withheld!.rule, withheld!.market, withheld!.morningHabit, withheld!.learnedPick]).toEqual([null, null, null, null]);
    expect(withheld!.amountAccess).toEqual({ kind: "withheld", reason: "other-workspace" });
    expect(unknownBase!.amountAccess).toBeNull();
  });

  test("배정 판정에 빠진 공고는 받는다고 보지 않고 판정 실패로 금액을 비운다", async () => {
    const record = await run(board({
      auctions: [auction({ auctionAttemptId: 1n })],
      access: { forWorkspace: async () => new Map() },
    }));
    if (record.state !== "confirmed") throw new Error("관심 지역을 확인한 화면이어야 한다");
    expect(record.rows[0]!.rule).toBeNull();
    expect(record.rows[0]!.amountAccess).toEqual({ kind: "withheld", reason: "unavailable" });
  });

  test("배정을 먼저 정하고 맡은 공고의 금액만 장부에 남긴다", async () => {
    const events: string[] = [];
    const recorded: Parameters<BidDisplayLedger["record"]>[0][] = [];
    const ledger: BidDisplayLedger = { record: async (input) => { events.push("ledger"); recorded.push(input); } };
    await run(board({
      auctions: [auction({ auctionAttemptId: 1n }), auction({ auctionAttemptId: 2n })],
      ledger,
      access: amountAccessGate({ withheld: new Map([[2n, "no-seat"]]), events }),
    }));
    expect(events).toEqual(["assign", "ledger"]);
    expect([...new Set(recorded[0]!.entries.map((entry) => entry.auctionAttemptId))]).toEqual([1n]);
  });

  test("운영자 둘러보기는 배정을 묻지 않는다", async () => {
    const asked: { workspaceId: bigint; auctionAttemptIds: readonly bigint[] }[] = [];
    const record = await run(board({
      auctions: [auction({ auctionAttemptId: 1n })],
      firm: firm([15653n]),
      businesses: "unreadable",
      access: amountAccessGate({ asked }),
    }), null, false, 101n, false, true);
    if (record.state !== "confirmed") throw new Error("둘러보기는 늘 confirmed다");
    expect(asked).toEqual([]);
    expect(record.amountAccessRequested).toBe(false);
    expect(record.rows[0]!.rule).not.toBeNull();
  });
});

describe("운영자 둘러보기", () => {
  test("업체가 넣은 참가제한지역 코드로 공고를 고르고, 관심 지역·등록 사업장·장부·아침 갱신은 건드리지 않는다", async () => {
    const asked: OpenAuctionQuery[] = [];
    const windows: FirmMarketWindow[] = [];
    const recorded: unknown[] = [];
    const ledger: BidDisplayLedger = { record: async (input) => { recorded.push(input); } };
    const browsed = firm([15653n, 15700n]);
    const record = await run(board({
      auctions: [auction({ auctionAttemptId: 1n })],
      asked,
      ledger,
      businesses: "unreadable",
      firm: browsed,
      firmWindows: windows,
    }), null, true, 101n);
    if (record.state !== "confirmed") throw new Error("확인된 화면이어야 한다");
    expect(asked[0]!.eligibilityAreaCodeValueIds).toEqual([15653n, 15700n]);
    // 지역을 고른 창과 값을 고른 창이 같은 달이어야 같은 회차 위에 선다.
    expect(windows[0]!.openedFrom.toString()).toBe("2026-06-30T15:00:00Z");
    expect(windows[0]!.openedBefore.toString()).toBe("2026-09-30T15:00:00Z");
    expect(record.decision).toMatchObject({ kind: "picked", linkedBusinesses: 1 });
    expect(record.browse).toBe(browsed);
    expect(record.habit).toBeNull();
    expect(record.rows.map((row) => row.morningHabit)).toEqual([null]);
    expect(recorded).toHaveLength(0);
  });

  test("창 안에 넣은 하한 90 공고가 없으면 목록을 읽지 않고 맞춤은 공고가 적다고 말한다", async () => {
    // 빈 지역 목록은 목록 reader에서 "지역 미관측 공고만"이 된다. 그 업체와 무관한 공고를 늘어놓지 않는다.
    const asked: OpenAuctionQuery[] = [];
    const record = await run(board({
      auctions: [auction({ auctionAttemptId: 1n })],
      asked,
      firm: firm([]),
      market: { findRounds: async () => [] },
    }), null, false, 101n);
    if (record.state !== "confirmed") throw new Error("확인된 화면이어야 한다");
    expect(asked).toHaveLength(0);
    expect(record.rows).toEqual([]);
    expect(record.truncated).toBe(false);
    expect(record.closesBeforeDate).toBe("2026-11-11");
    expect(record.decision).toMatchObject({ kind: "not-applicable", reasons: ["market-rounds-below-minimum"], marketRounds: 0 });
  });

  test("없는 업체를 고르면 공고를 읽지 않고 업체 없음으로 닫는다", async () => {
    const asked: OpenAuctionQuery[] = [];
    const recorded: unknown[] = [];
    const ledger: BidDisplayLedger = { record: async (input) => { recorded.push(input); } };
    const failure = await run(board({ asked, ledger, firm: firm([15653n]) }), null, false, 999n).then(
      () => null,
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(OperatorFirmNotFound);
    expect((failure as OperatorFirmNotFound).supplierPartyId).toBe(999n);
    expect(asked).toHaveLength(0);
    expect(recorded).toHaveLength(0);
  });

  test("업체 하나만 등록한 워크스페이스의 기본 화면과 그 업체 둘러보기는 같은 하한 90 값을 낸다", async () => {
    const auctions = [auction({ auctionAttemptId: 1n })];
    const own = await run(board({ auctions, businesses: [linked(101n)] }));
    const browsed = await run(board({ auctions, firm: firm([15653n]) }), null, false, 101n);
    if (own.state !== "confirmed" || browsed.state !== "confirmed") throw new Error("확인된 화면이어야 한다");
    expect(browsed.rows[0]!.market).toEqual(own.rows[0]!.market);
    expect(browsed.rows[0]!.rule).toEqual(own.rows[0]!.rule);
  });
});

describe("오늘 투찰 학습 맞춤", () => {
  const eightyEight = bidRate(canonicalDecimal("88.000", 3));

  test("요청하지 않으면 켜진 업체가 있어도 값 표를 읽지 않고 결정과 행의 학습 칸이 비어 있다", async () => {
    const learnedAsked: (readonly bigint[])[] = [];
    const record = await run(board({ auctions: [auction({ auctionAttemptId: 1n })], learnedFirm: 101n, learnedValues, learnedAsked }));
    if (record.state !== "confirmed") throw new Error("확인된 관심 지역이어야 한다");
    expect(record.learned).toBeNull();
    expect(record.rows.map((row) => row.learnedPick)).toEqual([null]);
    expect(learnedAsked).toHaveLength(0);
  });

  test("요청해도 켜진 업체가 없으면 off 결정이고 행의 학습 칸은 비어 있다", async () => {
    const record = await run(board({ auctions: [auction({ auctionAttemptId: 1n })] }), null, false, null, true);
    if (record.state !== "confirmed") throw new Error("확인된 관심 지역이어야 한다");
    expect(record.learned).toEqual({ kind: "off" });
    expect(record.rows.map((row) => row.learnedPick)).toEqual([null]);
  });

  test("요청하면 하한율 90%·기초금액 관측 공고만 값 표에 묻고, 학습 업체 값과 다른 사업장의 맞춤을 한 줄에 함께 낸다", async () => {
    const learnedAsked: (readonly bigint[])[] = [];
    const record = await run(board({
      auctions: [
        auction({ auctionAttemptId: 1n }),
        auction({ auctionAttemptId: 2n, floorRate: eightyEight }),
        auction({ auctionAttemptId: 3n, baseAmount: null }),
        auction({ auctionAttemptId: 4n, floorRate: null }),
      ],
      learnedFirm: 101n,
      learnedValues,
      learnedAsked,
    }), null, false, null, true);
    if (record.state !== "confirmed") throw new Error("확인된 관심 지역이어야 한다");
    expect(learnedAsked).toEqual([[1n]]);
    const [ninety, ...rest] = record.rows;
    const firmCell = ninety?.learnedPick?.firm;
    if (firmCell?.state !== "learned") throw new Error("학습 값이 나와야 한다");
    expect(firmCell.memoryRounds).toBe(412);
    expect(firmCell.position.amount.amount).toBe<string>("8960400.00");
    // 등록 사업자 둘 중 학습 업체(101)를 뺀 102 혼자의 맞춤이다.
    expect(ninety?.learnedPick?.others?.result.state).toBe("applicable");
    expect(rest.map((row) => row.learnedPick)).toEqual([null, null, null]);
    // 기본 맞춤 칸은 학습 맞춤과 무관하게 지금 그대로다 — 옛 화면이 보던 값을 바꾸지 않는다.
    expect(ninety?.market?.result.state).toBe("applicable");
  });

  test("학습 값이 있는 줄은 장부에 학습 방법·모형 판·기억 수로 남기고, 워크스페이스 전체 맞춤 줄은 남기지 않는다", async () => {
    const recorded: Parameters<BidDisplayLedger["record"]>[0][] = [];
    const ledger: BidDisplayLedger = { record: async (input) => { recorded.push(input); } };
    await run(board({ auctions: [auction({ auctionAttemptId: 1n })], learnedFirm: 101n, learnedValues, ledger }), null, false, null, true);
    const entries = recorded[0]!.entries;
    expect(entries.map((entry) => entry.method).sort()).toEqual(["learned", "national-rule"]);
    expect(entries.find((entry) => entry.method === "learned")).toMatchObject({
      auctionAttemptId: 1n,
      supplierPartyId: 101n,
      methodVersion: "0123456789ab",
      floorRate: "90.000",
      baseRelativeRates: ["89.6040"],
      singleBaseRelativeRate: null,
      basisPeriod: "2023-09~2026-08",
      basisCount: 412,
    });
  });

  test("학습 업체가 물러선 줄은 그 업체 혼자의 한 장을 맞춤 줄 하나로만 남겨 복기가 대조할 맞춤 줄이 공고마다 하나다", async () => {
    const recorded: Parameters<BidDisplayLedger["record"]>[0][] = [];
    const ledger: BidDisplayLedger = { record: async (input) => { recorded.push(input); } };
    const record = await run(board({
      auctions: [auction({ auctionAttemptId: 2n }), auction({ auctionAttemptId: 3n, floorRate: eightyEight })],
      learnedFirm: 101n,
      learnedValues,
      ledger,
    }), null, false, null, true);
    if (record.state !== "confirmed") throw new Error("확인된 관심 지역이어야 한다");
    const firmCell = record.rows[0]!.learnedPick?.firm;
    if (firmCell?.state !== "fallback") throw new Error("물러선 칸이어야 한다");
    const markets = recorded[0]!.entries.filter((entry) => entry.method === "market-pick");
    expect(markets).toHaveLength(1);
    expect(markets[0]).toMatchObject({
      auctionAttemptId: 2n,
      supplierPartyId: 101n,
      baseRelativeRates: [firmCell.position.baseRelativeRate],
      singleBaseRelativeRate: firmCell.position.baseRelativeRate,
    });
  });

  test("운영자가 학습 업체를 둘러보면 스위치 없이 워크스페이스 화면과 같은 학습 값을 내고 장부는 쓰지 않는다", async () => {
    const recorded: unknown[] = [];
    const ledger: BidDisplayLedger = { record: async (input) => { recorded.push(input); } };
    const auctions = [auction({ auctionAttemptId: 1n })];
    const own = await run(board({ auctions, learnedFirm: 101n, learnedValues }), null, false, null, true);
    const browsed = await run(board({ auctions, learnedValues, ledger, firm: firm([15653n]) }), null, false, 101n, true);
    if (own.state !== "confirmed" || browsed.state !== "confirmed") throw new Error("확인된 화면이어야 한다");
    expect(browsed.rows[0]!.learnedPick?.firm).toEqual(own.rows[0]!.learnedPick?.firm);
    expect(browsed.rows[0]!.learnedPick?.others).toBeNull();
    expect(recorded).toHaveLength(0);
  });
});

describe("넣을 공고의 사업장 값 칸(#533)", () => {
  const eightyEight = bidRate(canonicalDecimal("88.000", 3));

  test("학습 업체는 학습 값, 다른 사업장은 집 안 맞춤, 하한 88% 공고는 등록 순서의 전국 규칙 자리를 받는다", async () => {
    const recorded: Parameters<BidDisplayLedger["record"]>[0][] = [];
    const ledger: BidDisplayLedger = { record: async (input) => { recorded.push(input); } };
    const record = await runWithBusinessValues(board({
      auctions: [
        auction({ auctionAttemptId: 1n }),
        auction({ auctionAttemptId: 2n, floorRate: eightyEight }),
        auction({ auctionAttemptId: 3n, baseAmount: null }),
      ],
      learnedFirm: 101n,
      learnedValues,
      ledger,
    }));
    if (record.state !== "confirmed") throw new Error("확인된 관심 지역이어야 한다");
    const methods = record.rows.map((row) => row.businessValues?.map((entry) => [
      entry.registeredBusinessId,
      entry.value.kind === "value" ? entry.value.method : entry.value.kind,
    ]));
    expect(methods).toEqual([
      [[101n, "learned"], [102n, "market-pick"]],
      [[101n, "national-rule"], [102n, "national-rule"]],
      [[101n, "not-computed"], [102n, "not-computed"]],
    ]);
    const [first, second] = record.rows[1]!.businessValues!;
    // 규칙 자리는 등록 순서다. 한 집 사업장 둘이 같은 금액을 받지 않는다.
    expect(first?.value).not.toEqual(second?.value);
    // 학습 칸은 요청하지 않아 응답에 싣지 않는다. 값 칸은 같은 결정을 쓴다.
    expect(record.learned).toBeNull();
    // 장부에는 화면이 그린 방법만 남는다 — 학습 값과 88% 규칙 줄이다. 집 안 맞춤과 그리지 않은 맞춤 칸은 남기지 않는다.
    expect(recorded[0]!.entries.map((entry) => [entry.auctionAttemptId, entry.method])).toEqual([[1n, "learned"], [2n, "national-rule"]]);
  });

  test("이용권이 없으면 금액 칸을 모두 비우고 값 칸은 이용권 없음을 말하며 장부에 아무것도 남기지 않는다", async () => {
    const recorded: Parameters<BidDisplayLedger["record"]>[0][] = [];
    const ledger: BidDisplayLedger = { record: async (input) => { recorded.push(input); } };
    const record = await runWithBusinessValues(board({
      auctions: [auction({ auctionAttemptId: 1n })],
      learnedFirm: 101n,
      learnedValues,
      ledger,
      access: amountAccessGate({ withheld: new Map([[1n, "no-seat"]]) }),
    }));
    if (record.state !== "confirmed") throw new Error("확인된 관심 지역이어야 한다");
    const [row] = record.rows;
    expect([row?.rule, row?.market]).toEqual([null, null]);
    expect(row?.businessValues?.map((entry) => entry.value)).toEqual([{ kind: "no-pass" }, { kind: "no-pass" }]);
    expect(recorded.flatMap((input) => input.entries)).toEqual([]);
  });

  test("요청하지 않으면 줄에 값 칸이 없다", async () => {
    const record = await run(board({ auctions: [auction({ auctionAttemptId: 1n })] }));
    if (record.state !== "confirmed") throw new Error("확인된 관심 지역이어야 한다");
    expect(record.rows.map((row) => row.businessValues)).toEqual([null]);
  });
});
