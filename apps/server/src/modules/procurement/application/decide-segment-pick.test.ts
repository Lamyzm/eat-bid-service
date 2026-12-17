import { describe, expect, test } from "bun:test";
import { canonicalDecimal, fixedClock, krw, bidRate, Temporal } from "@eatbid/domain";

import { createUnitOfWork } from "../../../platform/database/unit-of-work";
import labFixture from "../domain/__fixtures__/segment-position-pick-lab.json";
import { floorRelativeRatio } from "../domain/market-position-pick";
import type { ParticipationGroup, ParticipationTable, SegmentRound } from "../domain/segment-position-pick";
import { DecideSegmentPick } from "./decide-segment-pick";
import type { FirmMarketRound } from "./market-round-reader";
import type { SegmentMarketReader, SegmentTarget } from "./segment-market-reader";

const groups = (rows: readonly (readonly [string, number, number])[]): ReadonlyMap<string, ParticipationGroup> =>
  new Map(rows.map(([key, bids, rounds]) => [key, { bids, rounds }]));
const participation: ParticipationTable = {
  organization: groups(labFixture.participation.organization as [string, number, number][]),
  eligibilityArea: groups(labFixture.participation.eligibilityArea as [string, number, number][]),
  location: groups(labFixture.participation.location as [string, number, number][]),
  overall: { bids: labFixture.participation.global[0]!, rounds: labFixture.participation.global[1]! },
};
const traitsOf = (row: { baseAmount: string | null; organization: string; eligibilityArea: string; location: string }) => ({
  baseAmount: row.baseAmount === null ? null : krw(canonicalDecimal(row.baseAmount, 2)),
  participation: { organization: row.organization, eligibilityArea: row.eligibilityArea, location: row.location },
});
const firm = labFixture.firms.find((one) => one.supplierPartyId === 1946)!;
const rounds: SegmentRound[] = firm.rounds.map((round) => ({
  competitorRatios: round.competitorRatios.map((ratio) => floorRelativeRatio(canonicalDecimal(ratio, 8))),
  traits: traitsOf(round),
}));
const targets: SegmentTarget[] = labFixture.targets.slice(0, 40).map((target) => ({
  auctionAttemptId: BigInt(target.attemptId),
  floorRate: bidRate(canonicalDecimal("90.000", 3)),
  baseAmount: traitsOf(target).baseAmount,
  traits: traitsOf(target),
}));
const reader: SegmentMarketReader = {
  findFirmRounds: async () => rounds,
  findParticipation: async () => participation,
  findTargets: async () => targets,
};
const subject = new DecideSegmentPick(
  createUnitOfWork({ transaction: (work) => work({ execute: async () => [] }) }),
  reader,
  fixedClock(Temporal.Instant.from("2026-12-06T01:00:00Z")),
);
const ids = targets.map((target) => target.auctionAttemptId);

describe("업체 묶음 V6(B0 회차 함께 쓰기)", () => {
  test("B0가 읽은 회차로 고른 V6는 자기 공고를 따로 읽어 고른 V6와 공고마다 같다(실험실 청솔 40공고)", async () => {
    const own = await subject.decide({ supplierPartyId: BigInt(1946), auctionAttemptIds: ids });
    // 받은 순서가 뒤섞여도(여기서는 거꾸로) (개찰 달, 공고 번호) 순으로 다시 세워 자기 공고 읽기와 같은 순서로 더해야 한다.
    const reused: FirmMarketRound[] = rounds.map((round, index) => ({
      ...round,
      auctionAttemptId: BigInt(index + 1),
      openedMonthKst: `2026-${String(9 + Math.floor((index * 3) / rounds.length)).padStart(2, "0")}`,
    })).reverse();
    const batch = await subject.decideFromRounds({ roundsByFirm: new Map([[BigInt(1946), reused]]), auctionAttemptIds: ids });

    const picks = (decision: Awaited<ReturnType<DecideSegmentPick["decide"]>> | undefined) =>
      decision?.kind === "picked" ? decision.values.map((value) => value.state === "picked" ? value.pick.multiple : value.reason) : decision?.kind;
    expect(own.kind).toBe("picked");
    expect(picks(batch.get(BigInt(1946)))).toEqual(picks(own));
  });
});
