import { describe, expect, test } from "bun:test";
import { bidRate, canonicalDecimal, fixedClock, krw, Temporal } from "@eatbid/domain";

import { createUnitOfWork } from "../../../platform/database/unit-of-work";
import { positionAmount } from "../domain/bid-position-rule";
import { floorRelativeRatio } from "../domain/market-position-pick";
import type { ParticipationTable, SegmentRound, SegmentTraits } from "../domain/segment-position-pick";
import { DecideSegmentPick } from "./decide-segment-pick";
import type { SegmentMarketReader, SegmentTarget, SegmentWindowQuery } from "./segment-market-reader";

const ninety = bidRate(canonicalDecimal("90.000", 3));
const keys = { organization: "7", eligibilityArea: "{15}", location: "{3}|{4}" };
const traits = (amount: string): SegmentTraits => ({ baseAmount: krw(canonicalDecimal(amount, 2)), participation: keys });

const rounds: SegmentRound[] = Array.from({ length: 70 }, (_, index) => ({
  competitorRatios: ["0.98800000", "0.99300000", "1.00100000"].map((ratio) => floorRelativeRatio(canonicalDecimal(ratio, 8))),
  traits: traits(index % 2 === 0 ? "1500000.00" : "6000000.00"),
}));
const participation: ParticipationTable = {
  organization: new Map([["7", { rounds: 10, bids: 120 }]]),
  eligibilityArea: new Map(),
  location: new Map(),
  overall: { rounds: 1000, bids: 30000 },
};

function target(id: bigint, floorRate = ninety as typeof ninety | null): SegmentTarget {
  const t = traits("10000000.00");
  return { auctionAttemptId: id, floorRate, baseAmount: t.baseAmount, traits: t };
}

function decider(options: { readonly rounds?: readonly SegmentRound[]; readonly asked?: SegmentWindowQuery[] } = {}) {
  const snapshot = createUnitOfWork({ transaction: (work) => work({ execute: async () => [] }) });
  const reader: SegmentMarketReader = {
    findFirmRounds: async (_snapshot, query) => { options.asked?.push(query); return options.rounds ?? rounds; },
    findParticipation: async () => participation,
    findTargets: async () => [target(1n), target(2n, bidRate(canonicalDecimal("88.000", 3))), target(3n, null)],
  };
  return new DecideSegmentPick(snapshot, reader, fixedClock(Temporal.Instant.from("2026-12-16T03:00:00Z")));
}

describe("V6 내부 계산 use case", () => {
  test("창은 B0와 같은 직전 석 달이고 하한 90 공고만 배수와 금액을 낸다", async () => {
    const asked: SegmentWindowQuery[] = [];
    const decision = await decider({ asked }).decide({ supplierPartyId: 1946n, auctionAttemptIds: [1n, 2n, 3n, 4n] });
    if (decision.kind !== "picked") throw new Error("골라야 한다");
    expect(asked[0]?.openedFrom.toString()).toBe("2026-08-31T15:00:00Z");
    expect(asked[0]?.openedBefore.toString()).toBe("2026-11-30T15:00:00Z");
    expect(decision.firmRounds).toBe(70);
    const [first, ...rest] = decision.values;
    if (first?.state !== "picked") throw new Error("하한 90 공고는 값이 있어야 한다");
    expect(first.pick.participationSource).toBe("organization");
    expect(first.pick.baseBand).toBe(4); // 1,000만 원은 경계라 위 대역(1000~2000만)이다
    expect(first.amount).toEqual(positionAmount(krw(canonicalDecimal("10000000.00", 2)), ninety, first.pick.multiple));
    expect(rest.map((value) => value.state === "not-applicable" ? value.reason : value.state))
      .toEqual(["floor-rate-outside-market-pick", "floor-rate-unobserved", "auction-not-found"]);
  });

  test("업체 지난 공고가 70건 미만이면 B0처럼 값을 내지 않는다", async () => {
    const decision = await decider({ rounds: rounds.slice(0, 69) }).decide({ supplierPartyId: 1946n, auctionAttemptIds: [1n] });
    expect(decision).toMatchObject({ kind: "not-applicable", reason: "firm-rounds-below-minimum", firmRounds: 69 });
  });
});
