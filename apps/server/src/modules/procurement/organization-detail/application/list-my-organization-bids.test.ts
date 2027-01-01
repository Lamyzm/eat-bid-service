import { describe, expect, test } from "bun:test";
import { canonicalDecimal, fixedClock, krw, observedBidRate, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { TransactionHandle, UnitOfWork } from "../../../../platform/database/unit-of-work";
import type { RegisteredBusinessRecord } from "../../../account/application/account-repository";
import { ListMyOrganizationBids } from "./list-my-organization-bids";
import type { OrganizationOwnBidFact, OrganizationOwnBidQuery, OrganizationOwnBidsRead } from "./organization-own-bid-reader";

const NOW = Temporal.Instant.from("2026-12-15T03:00:00Z");

const KNOWN: OrganizationOwnBidFact = {
  auctionAttemptId: 9001n,
  baseAmount: krw(canonicalDecimal("1000000.00", 2)),
  plannedAmount: krw(canonicalDecimal("990000.00", 2)),
  ownLowestRate: observedBidRate("90.100"),
  // 90.100% × 990,000 = 891,990원이다. 원천이 투찰률을 넷째 자리부터 버려 명단 금액은 그보다 몇 원 높다.
  ownLowestAmount: krw(canonicalDecimal("891994.00", 2)),
};

const business = (registeredBusinessId: bigint, supplier: RegisteredBusinessRecord["supplier"]): RegisteredBusinessRecord =>
  ({ registeredBusinessId, businessNumber: "9000000016", registeredAt: NOW, supplier, location: null });

async function bidsOf(registered: readonly RegisteredBusinessRecord[], read: OrganizationOwnBidsRead) {
  const asked: { workspaceId: bigint; query: OrganizationOwnBidQuery }[] = [];
  let listed = 0n;
  const snapshot = { run: (work: (handle: TransactionHandle) => Promise<unknown>) => work({} as TransactionHandle) } as unknown as UnitOfWork;
  const useCase = new ListMyOrganizationBids(snapshot, {
    list: async (_handle, workspaceId) => {
      listed = workspaceId;
      return registered;
    },
    find: async () => { throw new Error("사업장 하나를 찾지 않는다"); },
  }, {
    readOwnBids: async (_handle, query) => {
      asked.push({ workspaceId: listed, query });
      return read;
    },
  }, fixedClock(NOW));
  return { asked, record: await Effect.runPromise(useCase.execute({ workspaceId: 7n, organizationId: 41n })) };
}

describe("이 학교에 내가 넣은 값 use case(#1612)", () => {
  test("요청자의 사업장이 이어진 업체만 한 번씩 묻고, 이어지지 않은 사업장은 안 넣음이 아니라 모름으로 남긴다", async () => {
    const { asked, record } = await bidsOf([
      business(301n, { kind: "linked", supplierPartyId: 7701n }),
      business(302n, { kind: "linked", supplierPartyId: 7701n }),
      business(303n, { kind: "linked", supplierPartyId: 7702n }),
      business(304n, { kind: "evidence-conflict" }),
    ], { roundSummaryBuildId: 601n, bySupplier: new Map([[7701n, { bids: [KNOWN], sampleCount: 1 }]]) });

    expect(asked.map(({ workspaceId, query }) => [workspaceId, query.supplierPartyIds, query.openedBefore.toString()])).toEqual([
      [7n, [7701n, 7702n], "2026-12-15T02:40:00Z"],
    ]);
    expect(record.businesses.map((entry) => [entry.registeredBusinessId, entry.linked, entry.sampleCount, entry.bids.map((bid) => bid.rate?.toString())])).toEqual([
      [301n, true, 1, ["89.1994"]], [302n, true, 1, ["89.1994"]], [303n, true, 0, []], [304n, false, 0, []],
    ]);
  });

  test("명단에 금액이 없으면 투찰률에서 환산하고, 예정가격이나 투찰률을 모르면 넣은 회차는 남기고 값만 null이다", async () => {
    const { record } = await bidsOf([business(301n, { kind: "linked", supplierPartyId: 7701n })], {
      roundSummaryBuildId: 601n,
      bySupplier: new Map([[7701n, {
        bids: [{ ...KNOWN, plannedAmount: null }, { ...KNOWN, auctionAttemptId: 9002n, ownLowestRate: null }, { ...KNOWN, auctionAttemptId: 9003n, ownLowestAmount: null }],
        sampleCount: 3,
      }]]),
    });
    expect(record.businesses[0]?.bids.map((bid) => [bid.auctionAttemptId, bid.rate?.toString() ?? null])).toEqual([
      [9001n, null], [9002n, null], [9003n, "89.1990"],
    ]);
  });
});
