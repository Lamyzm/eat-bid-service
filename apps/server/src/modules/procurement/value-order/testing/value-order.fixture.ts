/** @module 책임: 값 배정 순서 시험이 쓰는 지어낸 배정 줄, 사업장, 회차 사실과 메모리 reader를 만든다(#1395). */
import { baseRelativeBidRate, bidRate, canonicalDecimal, krw, observedBidRate, Temporal, type Money } from "@eatbid/domain";

import type { OperatorTaskReader } from "../../../account/application/operator-task-reader";
import type { EligibilityAreaRecord } from "../../application/area-analysis-reader";
import { createUnitOfWork } from "../../../../platform/database/unit-of-work";
import type { ValueOrderBidRecord, ValueOrderBusinessRecord, ValueOrderLineRecord, ValueOrderReader, ValueOrderRoundRecord } from "../application/value-order-reader";
import { storedWinRatio } from "../domain/value-order-tally";

export const won = (amount: number): Money => krw(canonicalDecimal(`${amount}.00`, 2));
export const area = (codeValueId: bigint, label: string): EligibilityAreaRecord => ({ codeValueId, code: codeValueId.toString(), scheme: "eat:eligibility-area", label });

export function lineOf(input: {
  readonly workspace?: number; readonly business: number; readonly attempt: number; readonly sequence: number; readonly at: string;
  readonly amount?: number; readonly base?: number; readonly expected?: readonly [string, string] | null;
}): ValueOrderLineRecord {
  const expected = input.expected === undefined ? ["0.02000000", "0.02000000"] as const : input.expected;
  return {
    workspaceId: BigInt(input.workspace ?? 1), registeredBusinessId: BigInt(input.business), auctionAttemptId: BigInt(input.attempt),
    baseAmount: won(input.base ?? 1_000_000), sequence: input.sequence, rate: baseRelativeBidRate(canonicalDecimal("89.1000", 4)), amount: won(input.amount ?? 891_000),
    expected: expected === null ? null : storedWinRatio(expected[0]), firstExpected: expected === null ? null : storedWinRatio(expected[1]),
    expectedRoundCount: expected === null ? null : 80, ruleVersion: "split-1", assignedAt: Temporal.Instant.from(input.at),
  };
}

/** 사업장 번호에 700을 더한 업체로 이어진다. */
export const linked = (business: number, label: string): ValueOrderBusinessRecord => ({
  registeredBusinessId: BigInt(business), businessNumber: String(9_000_000_000 + business), supplier: { kind: "linked", supplierPartyId: BigInt(700 + business), label },
});

export function bidAt(rate: string, amount: number, floor = "90.000"): ValueOrderBidRecord {
  const valid = Number(rate) >= Number(floor);
  return {
    bidCount: 1, lowestRate: observedBidRate(rate), lowestAmount: won(amount),
    lowestValidRate: valid ? observedBidRate(rate) : null, lowestValidAmount: valid ? won(amount) : null,
  };
}

/** 하한율 90.000%, 예정가격이 기초금액과 같은 회차다. 하한 위 최저 투찰률이 `lowestValid`다. */
export function roundOf(attempt: number, openedAt: string, input: {
  readonly lowestValid: string | null; readonly validCount?: number; readonly observed?: boolean; readonly sourceFailed?: boolean; readonly bids?: ReadonlyMap<bigint, ValueOrderBidRecord>;
}): ValueOrderRoundRecord {
  return {
    round: {
      auctionAttemptId: BigInt(attempt), openedAt: Temporal.Instant.from(openedAt), organizationId: 41n, organizationLabel: "가온중학교", displayBidNo: null, title: null,
      baseAmount: won(1_000_000), plannedAmount: won(1_000_000), floorRate: bidRate(canonicalDecimal("90.000", 3)), rosterObserved: input.observed ?? true, bidderCount: 5,
      lowestValidRate: input.lowestValid === null ? null : observedBidRate(input.lowestValid), lowestValidAmount: null, ownBidCount: 0, ownLowestRate: null, ownLowestAmount: null, ownLowestValidRate: null,
      validSupplierCount: input.validCount ?? 3, soloBid: "not-allowed", awardDecision: null, awardMethodCodeValueId: null,
    },
    sourceFailed: input.sourceFailed ?? false,
    bids: input.bids ?? new Map(),
  };
}

export function readerOf(input: {
  readonly lines: readonly ValueOrderLineRecord[];
  readonly businesses: readonly ValueOrderBusinessRecord[];
  readonly areas?: ReadonlyMap<bigint, readonly EligibilityAreaRecord[]>;
  readonly rounds?: readonly ValueOrderRoundRecord[];
}): ValueOrderReader {
  const first = input.lines.map((line) => line.assignedAt).sort(Temporal.Instant.compare)[0] ?? null;
  return {
    firstAssignedAt: async () => first,
    lines: async () => input.lines,
    areas: async () => input.areas ?? new Map(),
    heads: async (_snapshot, ids) => new Map(ids.map((id) => [id, { openedAt: null, organizationLabel: "가온중학교", itemLabel: "육류" }])),
    businesses: async () => new Map(input.businesses.map((business) => [business.registeredBusinessId, business])),
    rounds: async () => new Map((input.rounds ?? []).map((round) => [round.round.auctionAttemptId, round])),
  };
}

export const snapshot = createUnitOfWork({ transaction: async (work) => work({}) });
export const customers: Pick<OperatorTaskReader, "describeCustomers"> = {
  describeCustomers: async (ids) => new Map(ids.map((id) => [id, { name: { kind: "operator", text: `고객 ${id}` }, lastContact: null }])),
};
