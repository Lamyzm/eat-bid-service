import { describe, expect, test } from "bun:test";
import { canonicalDecimal, krw } from "@eatbid/domain";

import labFixture from "./__fixtures__/segment-position-pick-lab.json";
import { floorRelativeRatio } from "./market-position-pick";
import { MARKET_POSITION_PICK } from "./market-position-pick-table";
import { PLANNED_RATIO_DISTRIBUTION } from "./planned-ratio-distribution-table";
import {
  expectedParticipantsOf,
  pickSegmentMultiples,
  type ParticipationGroup,
  type ParticipationTable,
  type SegmentRound,
  type SegmentTraits,
} from "./segment-position-pick";
import { SEGMENT_POSITION_PICK } from "./segment-position-pick-table";

interface LabTraits {
  readonly baseAmount: string | null;
  readonly organization: string;
  readonly eligibilityArea: string;
  readonly location: string;
}

function traitsOf(row: LabTraits): SegmentTraits {
  return {
    baseAmount: row.baseAmount === null ? null : krw(canonicalDecimal(row.baseAmount, 2)),
    participation: { organization: row.organization, eligibilityArea: row.eligibilityArea, location: row.location },
  };
}

function groups(rows: readonly (readonly [string, number, number])[]): ReadonlyMap<string, ParticipationGroup> {
  return new Map(rows.map(([key, bids, rounds]) => [key, { bids, rounds }]));
}

const labParticipation: ParticipationTable = {
  organization: groups(labFixture.participation.organization as [string, number, number][]),
  eligibilityArea: groups(labFixture.participation.eligibilityArea as [string, number, number][]),
  location: groups(labFixture.participation.location as [string, number, number][]),
  overall: { bids: labFixture.participation.global[0]!, rounds: labFixture.participation.global[1]! },
};

function pick(rounds: readonly SegmentRound[], targets: readonly SegmentTraits[], participation = labParticipation) {
  return pickSegmentMultiples({
    rounds, targets, participation,
    method: SEGMENT_POSITION_PICK, candidates: MARKET_POSITION_PICK.candidates, distribution: PLANNED_RATIO_DISTRIBUTION,
  });
}

function round(ratios: readonly string[], traits: SegmentTraits): SegmentRound {
  return { competitorRatios: ratios.map((ratio) => floorRelativeRatio(canonicalDecimal(ratio, 8))), traits };
}

const keys = { organization: "o1", eligibilityArea: "a1", location: "l1" };
const smallMarket: ParticipationTable = {
  organization: new Map([["o1", { rounds: 5, bids: 40 }], ["o2", { rounds: 4, bids: 400 }]]),
  eligibilityArea: new Map([["a1", { rounds: 10, bids: 1000 }]]),
  location: new Map(),
  overall: { rounds: 100, bids: 2000 },
};

describe("V6 묶음별 B0 계산", () => {
  test("예상 참여 수는 기관 → 참가제한지역 → 공고지역 → 전체 순으로 공고 5건 이상인 첫 무리 평균이다", () => {
    expect(expectedParticipantsOf(keys, smallMarket, 5)).toEqual({ value: 8, source: "organization" });
    expect(expectedParticipantsOf({ ...keys, organization: "o2" }, smallMarket, 5)).toEqual({ value: 100, source: "eligibility-area" });
    expect(expectedParticipantsOf({ organization: "x", eligibilityArea: "x", location: "x" }, smallMarket, 5))
      .toEqual({ value: 20, source: "overall" });
  });

  test("기초금액 경계 값은 위 대역에 들고 기초금액을 모르면 따로 모인다", () => {
    const at = (amount: string | null) => traitsOf({ baseAmount: amount, ...keys });
    const rounds = [round(["0.99500000"], at("1000000.00"))];
    const picks = pick(rounds, [at("1999999.99"), at("2000000.00"), at("20000000.00"), at(null)], smallMarket);
    expect(picks.map((one) => one.baseBand)).toEqual([0, 1, 5, null]);
    expect(picks.map((one) => one.participantBand)).toEqual([1, 1, 1, 1]);
  });

  test("칸에 지난 공고가 없으면 업체 전체 곡선(B0)과 같은 배수를 고른다", () => {
    const traits = traitsOf({ baseAmount: "1000000.00", ...keys });
    const rounds = [
      round(["0.98500000", "0.99000000"], traits),
      round(["0.99200000", "0.99600000"], traits),
    ];
    const [inCell, empty] = pick(rounds, [traits, traitsOf({ baseAmount: "50000000.00", ...keys })], smallMarket);
    expect(inCell!.cellRounds).toBe(2);
    expect(empty!.cellRounds).toBe(0);
    expect(empty!.baseBandRounds).toBe(0);
    expect(empty!.multiple).toBe(inCell!.multiple);
  });

  test("업체 지난 공고나 시장 집계가 없으면 고르지 않고 던진다", () => {
    const traits = traitsOf({ baseAmount: "1000000.00", ...keys });
    expect(() => pick([], [traits], smallMarket)).toThrow(RangeError);
    expect(() => pick([round(["0.99"], traits)], [traits], { ...smallMarket, overall: { rounds: 0, bids: 0 } })).toThrow(RangeError);
  });

  describe("실험실 동결본(2026-12 V6, code_hash 203321d8d98053f8)과 대조", () => {
    test("fixture는 같은 지문의 동결본에서 뽑았다", () => {
      expect(labFixture.source.code_hash).toBe(SEGMENT_POSITION_PICK.labCodeHash);
      expect(labFixture.source.window).toEqual(["2026-09", "2026-10", "2026-11"]);
    });

    test("해들·도란의 대상 공고 403건 배수와 기대가 실험실과 같다", () => {
      expect(labFixture.firms.map((firm) => firm.supplierPartyId)).toEqual([8001, 8004]);
      for (const firm of labFixture.firms) {
        const rounds = firm.rounds.map((row) => round(row.competitorRatios, traitsOf(row)));
        expect(rounds.length).toBeGreaterThanOrEqual(MARKET_POSITION_PICK.minimumRounds);
        const picks = pick(rounds, labFixture.targets.map(traitsOf));
        expect(picks.map((one) => Math.round(Number(one.multiple) * 10000))).toEqual(firm.multiples!);
        picks.forEach((one, index) => {
          expect(Math.abs(one.inSampleExpectedWinsPerRound - firm.expected![index]!)).toBeLessThan(1e-12);
        });
      }
    });

    test("해들 12-07 실험실 값 목록 두 공고는 9843·9945다(values-20261207-0239.csv)", () => {
      const firm = labFixture.firms.find((one) => one.supplierPartyId === 8001)!;
      const rounds = firm.rounds.map((row) => round(row.competitorRatios, traitsOf(row)));
      const [first, second] = pick(rounds, labFixture.targets.slice(0, 2).map(traitsOf));
      expect([labFixture.targets[0]!.attemptId, labFixture.targets[1]!.attemptId]).toEqual([9919436, 9923786]);
      expect([first!.multiple, second!.multiple]).toEqual(["0.9843", "0.9945"]);
    });
  });
});
