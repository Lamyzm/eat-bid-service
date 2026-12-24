import { describe, expect, test } from "bun:test";
import { baseRelativeBidRate, bidRate, canonicalDecimal, fixedClock, krw, observedBidRate, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { AuctionDrawCandidateRecord, AuctionDrawReader, AuctionDrawRecord } from "../auction-roster/application/auction-draw-reader";
import { auctionId } from "../domain/auction-id";
import type { AuctionRosterQuery, AuctionRosterRecord } from "./auction-roster-reader";
import { ProcurementDependencyUnavailable } from "./failures";
import { AuctionNotFound } from "./find-auction";
import { GetAuctionRoster } from "./get-auction-roster";

const AUCTION = auctionId(9n);
const at = (text: string) => Temporal.Instant.from(text);
const 개찰예정 = at("2026-02-24T01:00:00Z");

/** 원천이 개찰 전에 명단과 추첨을 보냈다고 치는 record다. 차단이 원천의 침묵이 아니라 우리 경계에서 나오는지 본다. */
const 명단: AuctionRosterRecord = {
  auctionId: AUCTION,
  revisionId: 99n,
  openedAt: 개찰예정,
  latestOpenedAt: 개찰예정,
  rows: [{
    submissionId: 1n, rosterOrdinal: 0, supplierPartyId: 3n, sourceSupplierAccountId: 4n, supplierName: "업체 가",
    amount: krw(canonicalDecimal("9012000.00", 2)), effectiveAmount: krw(canonicalDecimal("9012000.00", 2)),
    bidRate: observedBidRate(canonicalDecimal("90.120", 3)), rank: 1, submittedAt: null,
    sourceStatus: { codeValueId: 5n, code: "002", scheme: "eat:bid-status", label: "낙찰" }, withdrawal: null,
    drawNumbers: ["3", "11"],
  }],
  sourceRosterSize: 1,
  observedAt: 개찰예정,
  provenance: { sourceSystem: "eat", observationId: 6n, normalizedRecordId: 7n, contentSha256: "a".repeat(64) },
  award: {
    rosterOrdinal: 0, amount: krw(canonicalDecimal("9012000.00", 2)),
    bidRate: observedBidRate(canonicalDecimal("90.120", 3)), secondRate: null,
  },
};
const 후보: readonly AuctionDrawCandidateRecord[] = [
  { sequence: "1", baseRatio: canonicalDecimal("0.998000", 6), amount: krw(canonicalDecimal("9980000.00", 2)), selected: true },
  { sequence: "2", baseRatio: canonicalDecimal("1.001200", 6), amount: krw(canonicalDecimal("10012000.00", 2)), selected: false },
];

const won = (amount: string) => krw(canonicalDecimal(amount, 2));
/** 하한 금액은 87.745% × 10,012,345원 = 8,785,332.12025원이고 원 아래 둘째 자리까지 내려 8,785,332.12원이다. */
const 추첨: AuctionDrawRecord = {
  baseAmount: won("10000000.00"), plannedAmount: won("10012345.00"), floorRate: bidRate(canonicalDecimal("87.745", 3)), candidates: 후보,
};

function 조회(options: {
  readonly now: string;
  readonly record?: Partial<AuctionRosterRecord>;
  readonly draw?: Partial<AuctionDrawRecord>;
  readonly includeDraw?: boolean;
}) {
  const asked: { roster: AuctionRosterQuery[]; draw: bigint[] } = { roster: [], draw: [] };
  const draws: AuctionDrawReader = {
    findByRevision: async (revisionId) => { asked.draw.push(revisionId); return { ...추첨, ...options.draw }; },
  };
  const useCase = new GetAuctionRoster(
    { find: async (query) => { asked.roster.push(query); return { ...명단, ...options.record }; } },
    draws,
    fixedClock(at(options.now)),
  );
  return Effect.runPromise(useCase.execute({ auctionId: AUCTION, revisionId: null, includeDraw: options.includeDraw ?? true }))
    .then((view) => ({ view, asked }));
}

describe("회차 명단 use case", () => {
  const 추첨안읽음: AuctionDrawReader = { findByRevision: async () => { throw new Error("읽지 않아야 한다"); } };
  const clock = fixedClock(at("2026-12-24T00:00:00Z"));

  test("없는 revision은 공고 없음으로 전달한다", async () => {
    const useCase = new GetAuctionRoster({ find: async () => null }, 추첨안읽음, clock);
    await expect(Effect.runPromise(useCase.execute({ auctionId: AUCTION, revisionId: 99n, includeDraw: true })))
      .rejects.toBeInstanceOf(AuctionNotFound);
  });

  test("조회 장애는 정상적인 빈 명단으로 바꾸지 않는다", async () => {
    const useCase = new GetAuctionRoster({ find: async () => { throw new Error("offline"); } }, 추첨안읽음, clock);
    await expect(Effect.runPromise(useCase.execute({ auctionId: AUCTION, revisionId: null, includeDraw: false })))
      .rejects.toBeInstanceOf(ProcurementDependencyUnavailable);
  });

  test("추첨 조회 장애는 `추첨 미관측`으로 삼키지 않는다", async () => {
    const useCase = new GetAuctionRoster(
      { find: async () => 명단 }, { findByRevision: async () => { throw new Error("offline"); } }, clock,
    );
    await expect(Effect.runPromise(useCase.execute({ auctionId: AUCTION, revisionId: null, includeDraw: true })))
      .rejects.toBeInstanceOf(ProcurementDependencyUnavailable);
  });
});

describe("개찰 전 명단과 번호의 차단", () => {
  test("개찰 예정 시각 전에는 명단 줄·낙찰·명단 크기를 싣지 않고 추첨은 읽지도 않는다", async () => {
    const { view, asked } = await 조회({ now: "2026-02-24T00:59:59Z" });
    expect(view.roster.rows).toEqual([]);
    expect(view.roster.award).toBeNull();
    expect(view.roster.sourceRosterSize).toBeNull();
    expect(view.draw).toEqual({ state: "pending" });
    expect(asked.draw).toEqual([]);
  });

  test("추첨을 묻지 않은 기본 응답도 개찰 예정 시각 전에는 명단을 싣지 않는다", async () => {
    const { view } = await 조회({ now: "2026-02-24T00:59:59Z", includeDraw: false });
    expect(view.roster.rows).toEqual([]);
    expect(view.roster.award).toBeNull();
    expect(view.draw).toBeUndefined();
  });

  test("개찰 예정에서 20분이 지나기 전에는 자료에 명단이 있어도 줄·번호·후보를 싣지 않는다", async () => {
    const { view, asked } = await 조회({ now: "2026-02-24T01:19:59Z" });
    expect(view.roster.rows).toEqual([]);
    expect(view.roster.award).toBeNull();
    expect(view.draw).toEqual({ state: "pending" });
    expect(asked.draw).toEqual([]);
  });

  test("옛 개정본의 이른 개찰 시각으로 물어도 가장 새 개정본의 개찰 시각 전이면 열지 않는다", async () => {
    const { view, asked } = await 조회({
      now: "2026-02-24T03:00:00Z", record: { openedAt: 개찰예정, latestOpenedAt: at("2026-02-25T01:00:00Z") },
    });
    expect(view.roster.rows).toEqual([]);
    expect(view.draw).toEqual({ state: "pending" });
    expect(asked.draw).toEqual([]);
  });

  test("개찰 시각이 앞당겨져도 물은 개정본의 개찰 시각이 지나야 연다", async () => {
    const { view } = await 조회({
      now: "2026-02-24T03:00:00Z", record: { openedAt: at("2026-02-25T01:00:00Z"), latestOpenedAt: 개찰예정 },
    });
    expect(view.roster.rows).toEqual([]);
    expect(view.draw).toEqual({ state: "pending" });
  });

  test("개찰 예정 시각을 모르면 공개 전으로 본다", async () => {
    for (const record of [{ openedAt: null }, { latestOpenedAt: null }]) {
      const { view, asked } = await 조회({ now: "2026-12-24T00:00:00Z", record });
      expect(view.roster.rows).toEqual([]);
      expect(view.draw).toEqual({ state: "pending" });
      expect(asked.draw).toEqual([]);
    }
  });
});

describe("개찰 뒤 번호와 후보", () => {
  test("공개된 공고는 명단을 읽은 그 개정본의 후보를 원천 표시 그대로 싣는다", async () => {
    const { view, asked } = await 조회({ now: "2026-02-24T01:20:00Z" });
    expect(asked.draw).toEqual([99n]);
    expect(view.roster.rows).toHaveLength(1);
    expect(view.draw).toEqual({
      state: "observed",
      plannedAmount: won("10012345.00"),
      // 장부와 같은 셈이다: 87.745 × 10,012,345 ÷ 10,000,000 = 87.8533%, 올림(10,000,000 × 87.8533 / 100) = 8,785,330원.
      floor: { rate: baseRelativeBidRate(canonicalDecimal("87.8533", 4)), amount: won("8785330.00") },
      belowFloor: new Map([[0, false]]),
      candidates: 후보,
    });
    expect(view.roster.rows[0]?.drawNumbers).toEqual(["3", "11"]);
  });

  test("후보를 관측하지 못했으면 미관측이라 말하고 예정가격과 하한은 그대로 낸다", async () => {
    const { view } = await 조회({ now: "2026-02-24T01:20:00Z", draw: { candidates: null } });
    expect(view.draw).toMatchObject({ state: "not-observed", plannedAmount: won("10012345.00"), belowFloor: new Map([[0, false]]) });
    expect(view.draw).not.toHaveProperty("candidates");
  });

  test("하한미달은 %로 반올림한 값이 아니라 원 아래까지 센 하한 금액으로 정한다", async () => {
    const [row] = 명단.rows;
    // 8,785,332.00원과 하한 8,785,332.12원은 기초금액 대비 %로는 둘 다 87.8533%다.
    const amounts = ["8785332.00", "8785332.12", "8785333.00", null];
    const rows = amounts.map((amount, rosterOrdinal) => ({ ...row!, rosterOrdinal, effectiveAmount: amount === null ? null : won(amount) }));
    const { view } = await 조회({ now: "2026-02-24T01:20:00Z", record: { rows } });
    expect(view.draw).toMatchObject({ belowFloor: new Map([[0, true], [1, false], [2, false], [3, null]]) });
  });

  test("예정가격이나 하한율을 모르거나 예정가격이 단가면 하한과 하한미달을 모른다고 낸다", async () => {
    for (const draw of [{ plannedAmount: null }, { floorRate: null }, { plannedAmount: won("1250.00") }]) {
      const { view } = await 조회({ now: "2026-02-24T01:20:00Z", draw });
      expect(view.draw).toMatchObject({ state: "observed", floor: null, belowFloor: new Map([[0, null]]) });
    }
  });

  test("추첨을 묻지 않으면 읽지 않고 key도 만들지 않는다", async () => {
    const { view, asked } = await 조회({ now: "2026-02-24T01:20:00Z", includeDraw: false });
    expect(view.roster.rows).toHaveLength(1);
    expect(Object.hasOwn(view, "draw")).toBe(false);
    expect(asked.draw).toEqual([]);
  });
});
