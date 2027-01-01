import { describe, expect, test } from "bun:test";
import { myResultAuctionsV1ResponseSchema } from "@eatbid/contracts";
import { bidRate, canonicalDecimal, fixedClock, krw, observedBidRate, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { createUnitOfWork } from "../../../../platform/database/unit-of-work";
import type { RegisteredBusinessRecord } from "../../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../../account/application/registered-business-reader";
import type { SelectableValueModel } from "../../domain/value-model-selection";
import type { FirmReplayRecord, ReplayRoundRecord, ReplayValueReader } from "../../application/auction-ledger-replay";
import type { AuctionLedgerFactRecord, AuctionLedgerReader, AuctionLedgerWindow } from "../../application/auction-ledger-reader";
import { GetMyValueMethodWins } from "../../application/get-my-value-method-wins";
import type { MyAuctionLedgerReader } from "../../application/my-auction-ledger-reader";
import { MyResultTallyReader } from "../../application/my-result-tallies";
import type { ResultPeriodReader } from "../../application/result-period-reader";
import { toMyResultAuctionsResponse } from "../presentation/http/my-result-auctions.presenter";
import { ListMyResultAuctions, ResultAuctionCursorUnknown, type ListMyResultAuctionsInput, type MyResultAuctionsRecord } from "./list-my-result-auctions";
import type { ResultAuctionLabelReader } from "./result-auction-label-reader";
import { AccountReplayValues } from "../../shared/value-split/application/account-replay-values";

/** 2026-12-03 12:00 KST다. */
const NOW = Temporal.Instant.from("2026-12-03T03:00:00Z");

const business = (registeredBusinessId: bigint, supplierPartyId: bigint): RegisteredBusinessRecord => ({
  registeredBusinessId,
  businessNumber: "9000000016",
  registeredAt: Temporal.Instant.from("2026-01-10T02:25:00Z"),
  supplier: { kind: "linked", supplierPartyId },
  location: null,
});

/** 기초금액 100만 원, 예정가격 99만 원, 하한율 90%라 하한은 기초금액 대비 89.1%다. 낙찰은 늘 다른 업체(가나푸드)다. */
function fact(auctionAttemptId: bigint, supplierPartyId: bigint, openedAt: string, overrides: Partial<AuctionLedgerFactRecord> = {}): AuctionLedgerFactRecord {
  return {
    auctionAttemptId,
    supplierPartyId,
    openedAt: Temporal.Instant.from(openedAt),
    organizationId: 41n,
    organizationLabel: `학교-${auctionAttemptId}`,
    displayBidNo: `B-${auctionAttemptId}`,
    title: "축산물 구매",
    baseAmount: krw(canonicalDecimal("1000000.00", 2)),
    plannedAmount: krw(canonicalDecimal("990000.00", 2)),
    floorRate: bidRate(canonicalDecimal("90.000", 3)),
    rosterObserved: true,
    bidderCount: 9,
    lowestValidRate: observedBidRate("90.002"),
    lowestValidAmount: null,
    ownBidCount: 1,
    ownLowestRate: observedBidRate("89.100"),
    ownLowestAmount: null,
    ownLowestValidRate: null,
    validSupplierCount: 2,
    soloBid: "not-allowed",
    awardDecision: { supplierPartyId: 9001n, awardedRate: observedBidRate("91.200"), awardedAmount: null },
    winnerParty: { supplierPartyId: 9001n, label: "가나푸드" },
    itemLabel: "육류",
    ...overrides,
  };
}

const above = (rate: string) => ({ ownLowestRate: observedBidRate(rate), ownLowestValidRate: observedBidRate(rate) });

/**
 * 사업장 3(업체 7701)·5(업체 7702)가 넣은 공고다.
 * - 8001(10-10): 7701 하한미달. 8002(11-05): 7701 하한미달, 7702 하한 위(낙찰값보다 낮다 — 차이가 0보다 작다).
 * - 8003(11-10): 7701 낙찰. 8004·8005(11-12 같은 시각): 7701 하한 위. 8004는 낙찰값과 0.0495%p, 8005는 0.792%p 차이다.
 * - 8009(12-05)는 아직 개찰 전이라 목록에 들지 않는다.
 */
const ROSTER: AuctionLedgerFactRecord[] = [
  fact(8001n, 7701n, "2026-10-10T05:00:00Z"),
  fact(8002n, 7701n, "2026-11-05T05:00:00Z"),
  fact(8002n, 7702n, "2026-11-05T05:00:00Z", above("90.500")),
  fact(8003n, 7701n, "2026-11-10T05:00:00Z", {
    ...above("90.002"),
    awardDecision: { supplierPartyId: 7701n, awardedRate: observedBidRate("90.002"), awardedAmount: null },
    winnerParty: { supplierPartyId: 7701n, label: "다라유통" },
  }),
  fact(8004n, 7701n, "2026-11-12T05:00:00Z", above("91.250")),
  fact(8005n, 7701n, "2026-11-12T05:00:00Z", { ...above("92.000"), itemLabel: null, organizationLabel: "나래중학교" }),
  fact(8009n, 7701n, "2026-12-05T05:00:00Z", { awardDecision: null, winnerParty: null, rosterObserved: false }),
];

const round = (modelId: SelectableValueModel, won: boolean): ReplayRoundRecord => ({ modelId, multipleTenThousandths: 9913, won, inSample: false });
const rounds = (models: Partial<Record<SelectableValueModel, boolean>>) =>
  new Map(Object.entries(models).map(([modelId, won]) => [modelId as SelectableValueModel, round(modelId as SelectableValueModel, won)]));
/** K2로 견주면 8001은 그 값만 낙찰, 8002는 둘 다 놓침, 8003은 둘 다 낙찰, 8004는 K2 값이 없고, 8005는 둘 다 놓침이다. */
const FIRM: FirmReplayRecord = {
  months: [],
  rounds: new Map([
    [8001n, rounds({ k2: true, v6: false, b0: true })],
    [8002n, rounds({ k2: false, v6: true, b0: true })],
    [8003n, rounds({ k2: true, v6: true, b0: false })],
    [8004n, rounds({ b0: true })],
    [8005n, rounds({ k2: false, b0: false })],
    [8009n, rounds({ k2: true })],
  ]),
};

const inWindow = (openedAt: Temporal.Instant, window: AuctionLedgerWindow) =>
  Temporal.Instant.compare(openedAt, window.openedFrom) >= 0 && Temporal.Instant.compare(openedAt, window.openedBefore) < 0;

function harness() {
  const businesses = [business(3n, 7701n), business(5n, 7702n)];
  const registered: RegisteredBusinessReader = { find: async () => { throw new Error("쓰지 않는다"); }, list: async () => businesses };
  const labelReads: string[] = [];
  const replayReads: string[] = [];
  const ledger: AuctionLedgerReader = {
    roundSummaryBasis: async () => ({ buildId: 601n, publicationsAfterBuild: 0, resultsThrough: null }),
    findBySupplier: async () => [],
    findByOrganization: async () => [],
    organizationExists: async () => true,
    findCodeReferences: async () => new Map(),
    listPassPeriods: async () => [],
  };
  const factReads: string[] = [];
  const results: ResultPeriodReader = {
    findRosterResultFacts: async (_snapshot, input) => {
      factReads.push(input.auctionAttemptIds === undefined ? "구간 전체" : [...input.auctionAttemptIds].sort().join(","));
      return ROSTER.filter((row) => input.supplierPartyIds.includes(row.supplierPartyId) && inWindow(row.openedAt, input)
        && (input.auctionAttemptIds === undefined || input.auctionAttemptIds.includes(row.auctionAttemptId)));
    },
  };
  const ledgerRows: MyAuctionLedgerReader = {
    findRosterFacts: async (_snapshot, input) => {
      labelReads.push([...input.auctionAttemptIds ?? []].sort().join(","));
      return ROSTER.filter((row) => input.supplierPartyIds.includes(row.supplierPartyId) && inWindow(row.openedAt, input)
        && (input.auctionAttemptIds === undefined || input.auctionAttemptIds.includes(row.auctionAttemptId)));
    },
    findObservedRounds: async () => [],
    listMonthKeys: async () => [],
  };
  const replay: ReplayValueReader = {
    read: async (input) => {
      replayReads.push([...input.auctionAttemptIds].sort().join(","));
      return {
        build: { buildId: 7001n, computedAt: Temporal.Instant.from("2026-12-02T00:00:00Z") },
        byParty: new Map(input.supplierPartyIds.includes(7701n) ? [[7701n, FIRM]] : []),
      };
    },
  };
  const nameReads: string[] = [];
  const names: ResultAuctionLabelReader = {
    findLabels: async (_snapshot, ids) => {
      nameReads.push([...ids].sort().join(","));
      return new Map(ROSTER.filter((row) => ids.includes(row.auctionAttemptId))
        .map((row) => [row.auctionAttemptId, { organizationLabel: row.organizationLabel, title: row.title, displayBidNo: row.displayBidNo, itemLabel: row.itemLabel ?? null }]));
    },
  };
  const snapshot = createUnitOfWork({ transaction: (work) => work({} as never) });
  const tallies = new MyResultTallyReader(registered, ledger, ledgerRows, results, new AccountReplayValues(replay));
  return {
    list: new ListMyResultAuctions(snapshot, tallies, ledgerRows, names, fixedClock(NOW)),
    methodWins: new GetMyValueMethodWins(snapshot, tallies, ledgerRows, fixedClock(NOW)),
    labelReads,
    nameReads,
    replayReads,
    factReads,
  };
}

const input = (overrides: Partial<ListMyResultAuctionsInput> = {}): ListMyResultAuctionsInput => ({
  workspaceId: 4n,
  businessIds: null,
  range: { fromMonth: null, throughMonth: null },
  result: null,
  compare: null,
  search: null,
  cursor: null,
  ids: null,
  withCounts: false,
  ...overrides,
});

const run = (list: ListMyResultAuctions, request: ListMyResultAuctionsInput): Promise<MyResultAuctionsRecord> => Effect.runPromise(list.execute(request));
const ids = (record: MyResultAuctionsRecord) => record.rows.map((row) => row.auctionAttemptId);

describe("결과 공고 목록(#1244)", () => {
  test("공고 한 줄씩 개찰 늦은 순(같은 시각이면 id 큰 순)으로 내고 개찰 전 공고는 싣지 않는다", async () => {
    const { list } = harness();
    const record = await run(list, input());
    expect(ids(record)).toEqual([8005n, 8004n, 8003n, 8002n, 8001n]);
    expect(record.nextCursor).toBeNull();
    // 공고 하나에 사업장 둘이 넣으면 한 줄 안에 둘 다 있다 — 쪽 경계에서 갈리지 않는다.
    expect(record.rows.find((row) => row.auctionAttemptId === 8002n)?.mine.map((own) => own.registeredBusinessId)).toEqual([5n, 3n]);
    expect(record.rows.find((row) => row.auctionAttemptId === 8002n)?.result).toBe("above-floor");
    expect(record.counts).toBeNull();
  });

  test("날짜별 수는 쪽에 든 날마다 거름을 따른 그날 전체 공고 수와 낙찰 수다", async () => {
    const { list } = harness();
    const record = await run(list, input());
    expect(record.days.map(({ day, auctions, won }) => `${day}:${auctions}:${won}`)).toEqual([
      "2026-11-12:2:0", "2026-11-10:1:1", "2026-11-05:1:0", "2026-10-10:1:0",
    ]);
    // 쪽 키로 8005 다음부터 읽어도 11-12는 그날 전체(2건)를 센다.
    const next = await run(list, input({ cursor: 8005n }));
    expect(ids(next)).toEqual([8004n, 8003n, 8002n, 8001n]);
    expect(next.days[0]).toEqual({ day: "2026-11-12" as never, auctions: 2, won: 0 });
  });

  test("거름이 없으면 재생 값과 기관 이름은 쪽에 든 공고만 묻는다", async () => {
    const { list, labelReads, replayReads } = harness();
    const record = await run(list, input({ result: "won" }));
    expect(ids(record)).toEqual([8003n]);
    expect(replayReads).toEqual(["8003"]);
    expect(labelReads).toEqual(["8003"]);
    expect(record.replayBuild?.buildId).toBe(7001n);
  });

  test("찾기는 기간 전체의 이름 칸만 읽고 빈칸으로 나눈 낱말이 모두 어느 칸에든 있어야 맞는다", async () => {
    const { list, labelReads, nameReads } = harness();
    const record = await run(list, input({ search: "축산물 8004" }));
    expect(ids(record)).toEqual([8004n]);
    // 이름 칸은 기간 전체에서 읽고, 장부 사실은 맞은 쪽의 공고만 읽는다.
    expect(nameReads).toEqual(["8001,8002,8003,8004,8005"]);
    expect(labelReads).toEqual(["8004"]);
    expect(ids(await run(list, input({ search: "나래" })))).toEqual([8005n]);
    expect(ids(await run(list, input({ search: "육류 나래" })))).toEqual([]);
  });

  test("비교 거름은 고른 방식으로 견준 갈래이고 건수는 결과·비교 거름을 따르지 않는다", async () => {
    const { list } = harness();
    const differs = await run(list, input({ compare: { filter: "differs", method: "k2" }, withCounts: true }));
    expect(ids(differs)).toEqual([8001n]);
    expect(ids(await run(list, input({ compare: { filter: "both", method: "k2" } })))).toEqual([8003n]);
    expect(ids(await run(list, input({ compare: { filter: "mine-only", method: "k2" } })))).toEqual([]);
    expect(differs.counts?.results).toEqual({ total: 5, won: 1, aboveFloor: 3, belowFloor: 1, failed: 0, unknown: 0, rosterPending: 0 });
    expect(differs.counts?.compare.find((row) => row.method === "k2")).toEqual({ method: "k2", compared: 4, replayOnly: 1, mineOnly: 0, both: 1 });
  });

  test("비교 건수는 같은 구간 값 방식 집계의 숫자와 맞는다", async () => {
    const { list, methodWins } = harness();
    const range = { fromMonth: null, throughMonth: null };
    const counted = await run(list, input({ range, withCounts: true }));
    const wins = await Effect.runPromise(methodWins.execute({
      workspaceId: 4n, businessIds: null, range: { fromMonth: counted.span.fromMonth, throughMonth: counted.span.throughMonth }, missedMethod: null, cursor: null,
    }));
    for (const method of wins.methods) {
      const compare = counted.counts?.compare.find((row) => row.method === method.method);
      const figures = method.comparison;
      expect(compare?.compared).toBe(figures?.compared ?? 0);
      expect(compare?.replayOnly).toBe(figures?.replayWonMissed ?? 0);
      expect(compare?.both).toBe((figures?.replayWon ?? 0) - (figures?.replayWonMissed ?? 0));
      expect(compare?.mineOnly).toBe((figures?.won ?? 0) - (compare?.both ?? 0));
    }
  });

  test("사라진 쪽 키는 실패로 알리고 빈 쪽으로 위장하지 않는다", async () => {
    const { list } = harness();
    const failure = await Effect.runPromise(Effect.flip(list.execute(input({ cursor: 9999n }))));
    expect(failure).toBeInstanceOf(ResultAuctionCursorUnknown);
  });

  test("다시 읽기는 구간 안의 고른 공고만 싣고 쪽과 날짜별 수가 없다", async () => {
    const { list, replayReads } = harness();
    const record = await run(list, input({ ids: [8004n, 8009n, 9999n] }));
    expect(ids(record)).toEqual([8004n]);
    expect(record.days).toEqual([]);
    expect(record.nextCursor).toBeNull();
    expect(replayReads).toEqual(["8004"]);
  });

  test("다시 읽기는 결과 사실도 고른 공고만 묻고, 목록 첫 쪽은 구간 전체를 묻는다", async () => {
    const { list, factReads } = harness();
    await run(list, input({ ids: [8004n, 8009n] }));
    await run(list, input());
    expect(factReads).toEqual(["8004,8009", "구간 전체"]);
  });

  test("줄의 대표 내 값은 하한 위 값이고 방식 값은 사업장마다와 공고 대표가 함께 있다", async () => {
    const { list } = harness();
    const record = await run(list, input({ ids: [8002n, 8004n] }));
    const row8002 = record.rows.find((row) => row.auctionAttemptId === 8002n);
    // 7701은 하한미달(89.1%)이고 7702는 하한 위(90.5% × 0.99 = 89.595%)다. 대표는 하한 위 값이다.
    expect(row8002?.own?.rate).toBe("89.5950" as never);
    expect(row8002?.methods.k2).toMatchObject({ won: false, belowFloor: false });
    const row8004 = record.rows.find((row) => row.auctionAttemptId === 8004n);
    expect(row8004?.methods.k2).toBeNull();
    expect(row8004?.methods.b0).toMatchObject({ won: true });
    expect(row8004?.mine[0]?.methods.b0).toMatchObject({ won: true });
  });

  test("응답은 공개 계약을 통과하고 이용권과 상관없는 값만 싣는다", async () => {
    const { list } = harness();
    const response = toMyResultAuctionsResponse(await run(list, input({ compare: { filter: "differs", method: "selected" }, withCounts: true })), { withTitle: true });
    expect(myResultAuctionsV1ResponseSchema.parse(response)).toEqual(response);
    expect(response.compare?.map((row) => row.method)).toEqual(["selected", "k2", "b0", "v6"]);
    expect(response.rows.map((row) => row.title)).toEqual(response.rows.map(() => "축산물 구매"));
    const plain = toMyResultAuctionsResponse(await run(list, input()), { withTitle: false });
    expect(myResultAuctionsV1ResponseSchema.parse(plain)).toEqual(plain);
    expect("counts" in plain).toBe(false);
    expect(plain.rows.some((row) => "title" in row)).toBe(false);
    expect(plain.rows.find((row) => row.auctionId === "8005")?.itemLabel).toBeNull();
  });
});
