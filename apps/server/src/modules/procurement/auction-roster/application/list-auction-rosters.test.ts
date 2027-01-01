// 하한에 몇 원 모자란 투찰은 기초금액 대비 %가 하한과 같다. 명단과 학교 지난 회차의 하한미달이 그 %가 아니라 투찰률에서 나오는지 확인한다(#1604).
import { describe, expect, test } from "bun:test";
import { bidRate, canonicalDecimal, fixedClock, krw, observedBidRate, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { ListOrganizationRounds } from "../../organization-detail/application/list-organization-rounds";
import type { OrganizationRoundRead } from "../../organization-detail/application/organization-round-reader";
import type { AuctionRosterBundleRead } from "./auction-roster-bundle-reader";
import { ListAuctionRosters } from "./list-auction-rosters";

const won = (amount: string) => krw(canonicalDecimal(amount, 2));
const rate = (value: string) => observedBidRate(canonicalDecimal(value, 3));
const clock = fixedClock(Temporal.Instant.from("2026-12-15T03:00:00Z"));
const openedAt = Temporal.Instant.from("2026-12-01T02:00:00Z");

/** 하한은 예정가격 49,876,500원의 90%인 44,888,850원이다. 첫 줄은 3원 모자라고 둘째 줄은 하한과 같다. 둘 다 기초금액의 89.7777%다. */
const round = { baseAmount: won("50000000.00"), plannedAmount: won("49876500.00"), floorRate: bidRate(canonicalDecimal("90.000", 3)) };
const bids = [
  { supplierPartyId: 1n, amount: won("44888847.00"), bidRate: rate("89.999") },
  { supplierPartyId: 2n, amount: won("44888850.00"), bidRate: rate("90.000") },
];

describe("하한에 딱 붙은 투찰의 하한미달", () => {
  test("명단은 %가 하한과 같아도 몇 원 모자란 줄만 하한미달이라 한다", async () => {
    const roster: AuctionRosterBundleRead = {
      ...round, auctionAttemptId: 9n, openedAt, rosterObserved: true,
      rows: bids.map(({ amount, ...bid }) => ({ ...bid, submittedAmount: amount, name: null, rank: null, submittedAt: null })),
    };
    const record = await Effect.runPromise(new ListAuctionRosters({ readRosters: async () => ({ rosters: [roster], lineage: null }) }, clock).execute([9n]));
    const [view] = record.rosters;
    if (view?.state !== "observed") throw new Error("명단이 있어야 한다");
    expect(view.rows.map((row) => [String(row.rate), row.belowFloor])).toEqual([["89.7777", true], ["89.7777", false]]);
  });

  test("학교 지난 회차의 점도 같은 답을 낸다", async () => {
    const fact: OrganizationRoundRead["fact"] = {
      ...round, auctionAttemptId: 9n, openedAt, displayBidNo: null, organizationId: 41n, organizationLabel: null, title: null,
      rosterObserved: true, bidderCount: 2, soloBid: null, awardDecision: null,
      lowestValidRate: rate("90.000"), lowestValidAmount: won("44888850.00"), validSupplierCount: 1,
      ownBidCount: 0, ownLowestRate: null, ownLowestAmount: null, ownLowestValidRate: null,
    };
    const rounds = new ListOrganizationRounds({
      readRounds: async () => ({ rounds: [{ fact, items: [], bids }], sampleCount: 1, itemCounts: new Map(), itemUnobserved: 0, lineage: null, basis: null }),
    }, clock);
    const record = await Effect.runPromise(rounds.execute({
      organizationId: 41n, months: 24, itemFilter: { kind: "all" }, floorRate: null, before: null, around: null, pointsLimit: 1,
    }));
    expect(record.rounds[0]?.points?.map((point) => [String(point.rate), point.belowFloor])).toEqual([["89.7777", true], ["89.7777", false]]);
  });
});
