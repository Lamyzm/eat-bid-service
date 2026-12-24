import { describe, expect, test } from "bun:test";
import { bidRate, canonicalDecimal, fixedClock, krw, Temporal } from "@eatbid/domain";
import { createUnitOfWork } from "../../../platform/database/unit-of-work";
import type { RegisteredBusinessRecord } from "../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import { MARKET_PICK_FIXTURE } from "../domain/__fixtures__/market-position-pick";
import { kstMonth } from "../domain/kst-month";
import { floorRelativeRatio, type MarketRound } from "../domain/market-position-pick";
import { DecideMarketPick, marketPickFor } from "./decide-market-pick";
import type { MarketRoundQuery, MarketRoundReader } from "./market-round-reader";
import { marketRoundsOf } from "../../../../fixtures/per-firm-readers";
import { valueReads } from "../../../../fixtures/value-reads.fixture";

function business(supplierPartyId: bigint | null): RegisteredBusinessRecord {
  return {
    registeredBusinessId: supplierPartyId ?? 99n,
    businessNumber: "1234567890",
    registeredAt: Temporal.Instant.from("2026-10-10T02:25:00Z"),
    supplier: supplierPartyId === null ? { kind: "unobserved" } : { kind: "linked", supplierPartyId },
    location: null,
  };
}

/** 고정 예제 24건을 세 번 이어 붙여 최소 공고 수(70)를 넘긴다. */
const rounds: MarketRound[] = [0, 1, 2].flatMap(() => MARKET_PICK_FIXTURE.rounds.map((ratios) => ({
  competitorRatios: ratios.map((ratio) => floorRelativeRatio(canonicalDecimal(ratio, 8))),
})));

function decider(options: {
  readonly businesses: readonly RegisteredBusinessRecord[];
  readonly market?: Pick<MarketRoundReader, "findRounds">;
  readonly asked?: MarketRoundQuery[];
}) {
  const snapshot = createUnitOfWork({ transaction: (work) => work({ execute: async () => [] }) });
  const reader: RegisteredBusinessReader = { find: async () => ({ kind: "not-found" }), list: async () => options.businesses };
  const market: Pick<MarketRoundReader, "findRounds"> = options.market ?? {
    findRounds: async (_snapshot, query) => { options.asked?.push(query); return rounds; },
  };
  return new DecideMarketPick(snapshot, reader, marketRoundsOf(market), fixedClock(Temporal.Instant.from("2026-10-12T03:00:00Z")), valueReads());
}

const ninety = bidRate(canonicalDecimal("90.000", 3));
const tenMillion = krw(canonicalDecimal("10000000.00", 2));

describe("이번 달 맞춤 배수 결정", () => {
  test("등록 사업자가 둘이면 두 장·한 장 배수와 예비 셋을 고르고 창은 직전 3개월 KST 달이다", async () => {
    const asked: MarketRoundQuery[] = [];
    const decision = await decider({ businesses: [business(101n), business(102n)], asked }).decide({ workspaceId: 4n });
    if (decision.kind !== "picked") throw new Error("골라야 한다");
    expect(decision.window).toEqual({ fromMonth: kstMonth("2026-07"), throughMonth: kstMonth("2026-09"), currentMonth: kstMonth("2026-10") });
    expect(asked[0]?.openedFrom.toString()).toBe("2026-06-30T15:00:00Z");
    expect(asked[0]?.openedBefore.toString()).toBe("2026-09-30T15:00:00Z");
    expect(decision.pick.multiples).toEqual(["0.9934", "0.9960"]);
    expect(decision.single.multiples).toEqual(["0.9936"]);
    expect(decision.spares).toHaveLength(3);
    expect(decision.marketRounds).toBe(72);
    expect(decision.linkedBusinesses).toBe(2);
  });

  test("배수는 한 번 고르고 공고마다 금액만 바꾼다 — 하한율 88 공고는 맞춤 밖이다", async () => {
    const decision = await decider({ businesses: [business(101n), business(102n)] }).decide({ workspaceId: 4n });
    const applied = marketPickFor(decision, { baseAmount: tenMillion, floorRate: ninety });
    if (applied.state !== "applicable") throw new Error("적용 대상이어야 한다");
    expect(applied.positions.map((position) => position.amount.amount)).toEqual<string[]>(["8940600.00", "8964000.00"]);
    expect(applied.single.amount.amount).toBe<string>("8942400.00");
    expect(marketPickFor(decision, { baseAmount: tenMillion, floorRate: bidRate(canonicalDecimal("88.000", 3)) }))
      .toEqual({ state: "not-applicable", reasons: ["floor-rate-outside-market-pick"], marketRounds: null });
    expect(marketPickFor(decision, { baseAmount: tenMillion, floorRate: null }))
      .toEqual({ state: "not-applicable", reasons: ["floor-rate-unobserved"], marketRounds: null });
  });

  test("등록 사업자가 하나면 두 장 대신 한 장 배수를 1번으로 쓴다", async () => {
    const decision = await decider({ businesses: [business(101n), business(null)] }).decide({ workspaceId: 4n });
    if (decision.kind !== "picked") throw new Error("골라야 한다");
    expect(decision.pick.multiples).toEqual(decision.single.multiples);
    expect(decision.linkedBusinesses).toBe(1);
  });

  test("운영자가 업체 하나를 둘러보면 등록 사업자를 읽지 않고 그 업체 시장에서 한 장을 고른다 — 사업자 하나인 워크스페이스와 같다", async () => {
    const asked: MarketRoundQuery[] = [];
    const reader: RegisteredBusinessReader = {
      find: async () => ({ kind: "not-found" }),
      list: async () => { throw new Error("둘러보기는 등록 사업장을 읽지 않는다"); },
    };
    const market: Pick<MarketRoundReader, "findRounds"> = { findRounds: async (_snapshot, query) => { asked.push(query); return rounds; } };
    const snapshot = createUnitOfWork({ transaction: (work) => work({ execute: async () => [] }) });
    const browsed = await new DecideMarketPick(snapshot, reader, marketRoundsOf(market), fixedClock(Temporal.Instant.from("2026-10-12T03:00:00Z")), valueReads())
      .decide({ supplierPartyId: 101n, month: kstMonth("2026-10") });
    const owned = await decider({ businesses: [business(101n)] }).decide({ workspaceId: 4n });
    if (browsed.kind !== "picked" || owned.kind !== "picked") throw new Error("골라야 한다");
    expect(asked[0]?.supplierPartyIds).toEqual([101n]);
    expect(browsed.linkedBusinesses).toBe(1);
    expect(browsed.pick).toEqual(owned.pick);
    expect(browsed.single).toEqual(owned.single);
    expect(browsed.spares).toEqual(owned.spares);
  });

  test("관측된 등록 사업자가 없으면 시장을 읽지 않고, 창 공고가 70건 미만이면 공고 수와 함께 닫는다", async () => {
    const asked: MarketRoundQuery[] = [];
    const none = await decider({ businesses: [business(null)], asked }).decide({ workspaceId: 4n });
    expect(none).toMatchObject({ kind: "not-applicable", reasons: ["no-linked-business"], marketRounds: null });
    expect(asked).toHaveLength(0);
    const few = await decider({ businesses: [business(101n)], market: { findRounds: async () => rounds.slice(0, 69) } })
      .decide({ workspaceId: 4n });
    expect(few).toMatchObject({ kind: "not-applicable", reasons: ["market-rounds-below-minimum"], marketRounds: 69 });
    expect(marketPickFor(few, { baseAmount: tenMillion, floorRate: ninety }))
      .toEqual({ state: "not-applicable", reasons: ["market-rounds-below-minimum"], marketRounds: 69 });
  });

  test("공고 하나의 하한율을 넘기면 맞춤 밖 하한율이나 미관측일 때 시장을 읽지 않고 닫는다", async () => {
    const asked: MarketRoundQuery[] = [];
    const subject = decider({ businesses: [business(101n)], asked });
    expect(await subject.decide({ workspaceId: 4n, floorRate: bidRate(canonicalDecimal("88.000", 3)) }))
      .toMatchObject({ kind: "not-applicable", reasons: ["floor-rate-outside-market-pick"], marketRounds: null });
    expect(await subject.decide({ workspaceId: 4n, floorRate: null }))
      .toMatchObject({ kind: "not-applicable", reasons: ["floor-rate-unobserved"], marketRounds: null });
    expect(asked).toHaveLength(0);
  });

  test("업체 여럿의 혼자 맞춤을 한 스냅샷에서 고르고 업체마다 따로 고른 것과 같다(#1046)", async () => {
    const asked: MarketRoundQuery[] = [];
    const subject = decider({ businesses: [], asked });
    const month = kstMonth("2026-10");
    const firms = await subject.decideFirms({ supplierPartyIds: [101n, 102n], month });
    expect(asked.map((query) => [...query.supplierPartyIds])).toEqual([[101n], [102n]]);
    for (const party of [101n, 102n]) {
      expect(firms.get(party)).toEqual(await subject.decide({ supplierPartyId: party, month }));
    }
    expect((await subject.decideFirms({ supplierPartyIds: [], month })).size).toBe(0);
  });

  test("업체 여럿의 시장을 읽지 못하면 업체마다 계산하지 못했다는 결정으로 닫는다(#1046)", async () => {
    const broken = { findRounds: async () => { throw new Error("private connection failure"); } };
    const firms = await decider({ businesses: [], market: broken }).decideFirms({ supplierPartyIds: [101n, 102n], month: kstMonth("2026-10") });
    expect([...firms.values()].map((decision) => decision.kind === "not-applicable" ? decision.reasons : null))
      .toEqual([["market-data-unavailable"], ["market-data-unavailable"]]);
  });

  test("시장 조회가 실패하면 예외 대신 계산하지 못했다는 결정으로 닫는다", async () => {
    const broken: Pick<MarketRoundReader, "findRounds"> = { findRounds: async () => { throw new Error("private connection failure"); } };
    const decision = await decider({ businesses: [business(101n)], market: broken }).decide({ workspaceId: 4n });
    expect(decision).toMatchObject({ kind: "not-applicable", reasons: ["market-data-unavailable"], marketRounds: null });
  });
});
