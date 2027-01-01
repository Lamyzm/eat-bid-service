import { describe, expect, test } from "bun:test";
import { maxOrganizationHistoryRounds } from "@eatbid/contracts";
import { bidRate, canonicalDecimal, fixedClock, krw, observedBidRate, Temporal } from "@eatbid/domain";
import { Effect, Exit } from "effect";

import { OrganizationNotFound } from "../../application/organization-not-found";
import { ListOrganizationRoundHistory } from "./list-organization-round-history";
import type { OrganizationHistoryDecision, OrganizationRoundHistoryQuery, OrganizationRoundHistoryRead } from "./organization-round-history-reader";

const NOW = Temporal.Instant.from("2026-12-15T03:00:00Z");
const OPENED = Temporal.Instant.from("2018-04-02T02:00:00Z");
const EMPTY: OrganizationRoundHistoryRead = { rounds: [], sampleCount: 0, lineage: null, basis: null };

function roundOf(decision: OrganizationHistoryDecision, floorRate: string | null = "90.000"): OrganizationRoundHistoryRead {
  return {
    ...EMPTY,
    sampleCount: 1,
    rounds: [{
      auctionAttemptId: 9001n, openedAt: OPENED, baseAmount: krw(canonicalDecimal("1000000.00", 2)), plannedAmount: krw(canonicalDecimal("990000.00", 2)),
      floorRate: floorRate === null ? null : bidRate(canonicalDecimal(floorRate, 3)), decision,
    }],
  };
}

function listing(read: OrganizationRoundHistoryRead | null) {
  const asked: OrganizationRoundHistoryQuery[] = [];
  const history = new ListOrganizationRoundHistory({
    readHistory: async (query) => {
      asked.push(query);
      return read;
    },
  }, fixedClock(NOW));
  return { asked, execute: () => history.execute({ organizationId: 41n, itemFilter: { kind: "all" } }) };
}

const valuesOf = async (read: OrganizationRoundHistoryRead) =>
  (await Effect.runPromise(listing(read).execute())).rounds.map((round) => [round.winning, round.floor].map((value) => value?.toString() ?? null));

const undecided = (overrides: Partial<Extract<OrganizationHistoryDecision, { kind: "undecided" }>> = {}): OrganizationHistoryDecision => ({
  kind: "undecided", rosterObserved: true, lowestValidRate: observedBidRate("90.100"), lowestValidAmount: null, validSupplierCount: 2, soloBid: null, ...overrides,
});

describe("학교의 처음 회차부터 지금까지 use case(#1612)", () => {
  test("시작을 두지 않고 명단을 공개한 시각까지, 계약의 상한만큼 묻는다", async () => {
    const { asked, execute } = listing(EMPTY);
    await Effect.runPromise(execute());
    expect(asked).toEqual([{
      organizationId: 41n, itemFilter: { kind: "all" }, openedBefore: Temporal.Instant.from("2026-12-15T02:40:00Z"), limit: maxOrganizationHistoryRounds,
    }]);
  });

  test("낙찰 결정이 있으면 그 값을, 없으면 하한 위 최저를 낙찰값으로 옮긴다", async () => {
    const award = { supplierPartyId: 7701n, awardedRate: observedBidRate("89.500"), awardedAmount: null };
    expect(await valuesOf(roundOf({ kind: "decided", award }))).toEqual([["88.6050", "89.1000"]]);
    expect(await valuesOf(roundOf(undecided()))).toEqual([["89.1990", "89.1000"]]);
  });

  test("명단에 금액이 있으면 투찰률에서 환산하지 않고 그 금액을 기초금액으로 나눈다(#1604)", async () => {
    const award = { supplierPartyId: 7701n, awardedRate: observedBidRate("89.500"), awardedAmount: krw(canonicalDecimal("886057.00", 2)) };
    expect(await valuesOf(roundOf({ kind: "decided", award }))).toEqual([["88.6057", "89.1000"]]);
    expect(await valuesOf(roundOf(undecided({ lowestValidAmount: krw(canonicalDecimal("891994.00", 2)) })))).toEqual([["89.1994", "89.1000"]]);
  });

  test("유찰과 결과를 정하지 못한 회차, 하한을 모르는 회차는 0이 아니라 null이다", async () => {
    expect(await valuesOf(roundOf(undecided({ lowestValidRate: null, validSupplierCount: 0 })))).toEqual([[null, "89.1000"]]);
    expect(await valuesOf(roundOf(undecided({ validSupplierCount: 1 })))).toEqual([[null, "89.1000"]]);
    expect(await valuesOf(roundOf(undecided({ rosterObserved: false })))).toEqual([[null, "89.1000"]]);
    expect(await valuesOf(roundOf(undecided(), null))).toEqual([[null, null]]);
  });

  test("낙찰률이 음수이거나 10,000%를 넘는 회차는 그 낙찰값만 모름이고 나머지는 그대로 온다", async () => {
    for (const awardedRate of ["-1.000", "10000.000", "123456.789"]) {
      const award = { supplierPartyId: 7701n, awardedRate: observedBidRate(awardedRate), awardedAmount: krw(canonicalDecimal("886057.00", 2)) };
      expect(await valuesOf(roundOf({ kind: "decided", award }))).toEqual([[null, "89.1000"]]);
    }
  });

  test("기관이 없으면 빈 목록이 아니라 없는 기관으로 실패한다", async () => {
    const exit = await Effect.runPromiseExit(listing(null).execute());
    expect(Exit.isFailure(exit) && exit.cause.toString()).toContain(OrganizationNotFound.name);
  });
});
