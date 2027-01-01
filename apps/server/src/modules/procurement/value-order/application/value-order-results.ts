/**
 * @module 책임: 값을 받은 사업장이 실제로 넣은 투찰과 그 공고의 결과를 명단 사실에서 고르는 판정을 소유한다(#1395).
 *
 * 배정한 값이 하한선보다 낮았는지는 판정에 쓰지 않는다. 고객이 다른 금액을 넣었을 수 있다. 낙찰·하한미달·유찰은 결과 화면과 같은 장부 규칙이 정한다.
 */
import { Temporal, type Money } from "@eatbid/domain";

import type { TransactionHandle } from "../../../../platform/database/unit-of-work";
import { compareAmounts, ledgerRoundRowFacts, ledgerRowFacts, submittedValueOf, type LedgerValue } from "../../application/auction-ledger-row";
import { myAuctionLedgerResultOf } from "../../application/my-auction-ledger-result";
import { rosterPublished } from "../../shared/roster-publication/application/roster-publication";
import type { ValueOrderNoticeGroup } from "./value-order-month";
import { unique } from "./value-order-month";
import type { ValueOrderBidRecord, ValueOrderBusinessRecord, ValueOrderReader, ValueOrderRoundRecord } from "./value-order-reader";

/** 명단을 이만큼 기다려도 읽지 못하면 결과 전이 아니라 확인하지 못한 결과다. */
const ROSTER_WAIT = Temporal.Duration.from({ hours: 24 });

export type ValueOrderResult = "pending" | "not-bid" | "won" | "below-floor" | "other-won" | "failed" | "unknown";

/** 넣은 금액과 그 금액의 기초금액 대비 %다. 배정한 값·하한선과 같은 단위로 견준다. */
export interface ValueOrderBid extends LedgerValue {
  readonly sameAsAssigned: boolean;
}

export type ValueOrderNoticeResult =
  | { readonly state: "won"; readonly registeredBusinessId: bigint }
  | { readonly state: "pending" | "other-won" | "failed" | "unknown" };

export interface ValueOrderOutcome {
  readonly notice: ValueOrderNoticeResult;
  /** 명단이 공개된 공고의 실제 하한선이다. */
  readonly floor: LedgerValue | null;
  /** 등록 사업장 id마다의 결과다. */
  readonly businesses: ReadonlyMap<bigint, { readonly result: ValueOrderResult; readonly bid: ValueOrderBid | null }>;
}

/** 공고들의 명단 사실을 한 번에 읽는다. 업체를 하나로 가린 사업장만 짝으로 묻는다. */
export function readValueOrderRounds(reader: ValueOrderReader, snapshot: TransactionHandle, input: {
  readonly notices: readonly ValueOrderNoticeGroup[];
  readonly businesses: ReadonlyMap<bigint, ValueOrderBusinessRecord>;
  readonly openedFrom: Temporal.Instant;
  readonly asOf: Temporal.Instant;
}): Promise<ReadonlyMap<bigint, ValueOrderRoundRecord>> {
  const pairs = new Map(input.notices.flatMap((notice) => notice.assigned.flatMap(({ line }) => {
    const supplier = input.businesses.get(line.registeredBusinessId)?.supplier;
    if (supplier?.kind !== "linked") return [];
    const pair = { auctionAttemptId: notice.auctionAttemptId, supplierPartyId: supplier.supplierPartyId };
    return [[`${pair.auctionAttemptId}:${pair.supplierPartyId}`, pair] as const];
  })));
  return reader.rounds(snapshot, {
    auctionAttemptIds: unique(input.notices.map((notice) => notice.auctionAttemptId)),
    pairs: [...pairs.values()],
    openedFrom: input.openedFrom,
    openedBefore: input.asOf,
  });
}

/**
 * 공고 하나의 결과다. `openedAt`은 공고 머리의 개찰 시각이다. 명단이 공개되는 시각(개찰 20분 뒤) 전에는 원천이 먼저 보낸 사실이 있어도 결과 전이다.
 * 명단이 공개됐는데 이 사업장의 투찰이 없을 때만 `not-bid`다.
 */
export function valueOrderOutcomeOf(input: {
  readonly notice: ValueOrderNoticeGroup;
  readonly openedAt: Temporal.Instant | null;
  readonly round: ValueOrderRoundRecord | undefined;
  readonly businesses: ReadonlyMap<bigint, ValueOrderBusinessRecord>;
  readonly asOf: Temporal.Instant;
}): ValueOrderOutcome {
  const { notice, openedAt, round, asOf } = input;
  const same = (state: "pending" | "failed" | "unknown"): ValueOrderOutcome => ({
    notice: { state },
    floor: null,
    businesses: new Map(notice.assigned.map(({ line }) => [line.registeredBusinessId, { result: state, bid: null }])),
  });
  if (openedAt === null || !rosterPublished(openedAt, asOf)) return same("pending");
  if (round === undefined || !round.round.rosterObserved) {
    if (round?.sourceFailed === true) return same("failed");
    return same(Temporal.Instant.compare(asOf, openedAt.add(ROSTER_WAIT)) < 0 ? "pending" : "unknown");
  }
  const suppliers = new Map(notice.assigned.map(({ line }) => [line.registeredBusinessId, input.businesses.get(line.registeredBusinessId)?.supplier]));
  const businesses = new Map(notice.assigned.map(({ line }) => {
    const supplier = suppliers.get(line.registeredBusinessId);
    // 번호가 업체 둘을 가리키면 명단에 이 사업장이 있는지 가릴 수 없다. 업체로 관측된 적이 없는 번호는 이 명단에도 없다.
    if (supplier === undefined || supplier.kind === "conflict") return [line.registeredBusinessId, { result: "unknown", bid: null }] as const;
    const bid = supplier.kind === "linked" ? round.bids.get(supplier.supplierPartyId) : undefined;
    if (supplier.kind !== "linked" || bid === undefined) return [line.registeredBusinessId, { result: "not-bid", bid: null }] as const;
    return [line.registeredBusinessId, resultOfBid(round, supplier.supplierPartyId, bid, line.amount)] as const;
  }));
  const facts = ledgerRoundRowFacts(round.round);
  const winner = [...businesses].find(([, entry]) => entry.result === "won");
  const unresolved = [...suppliers.values()].some((supplier) => supplier === undefined || supplier.kind === "conflict");
  const state = facts.outcome.state === "failed" ? "failed" : facts.outcome.state === "undetermined" || unresolved ? "unknown" : "other-won";
  return {
    notice: winner === undefined ? { state } : { state: "won", registeredBusinessId: winner[0] },
    floor: facts.floor,
    businesses,
  };
}

function resultOfBid(
  { round }: ValueOrderRoundRecord,
  supplierPartyId: bigint,
  bid: ValueOrderBidRecord,
  assignedAmount: Money,
): { readonly result: ValueOrderResult; readonly bid: ValueOrderBid | null } {
  const facts = ledgerRowFacts({
    ...round, supplierPartyId, ownBidCount: bid.bidCount, ownLowestRate: bid.lowestRate, ownLowestAmount: bid.lowestAmount,
    ownLowestValidRate: bid.lowestValidRate,
  });
  const ledger = myAuctionLedgerResultOf(facts, round.rosterObserved);
  // 한 업체가 여러 번 넣었으면 낙찰은 하한 이상에서 가장 낮은 투찰이 정한다. 그 밖에는 장부가 판정한 가장 낮은 투찰이다.
  const amount = ledger === "won" ? bid.lowestValidAmount ?? bid.lowestAmount : bid.lowestAmount;
  const submitted = amount === null ? null : submittedValueOf(amount, round.baseAmount);
  return {
    result: ledger === "above-floor" ? "other-won" : ledger === "roster-pending" ? "unknown" : ledger,
    bid: submitted === null ? null : { ...submitted, sameAsAssigned: compareAmounts(submitted.amount, assignedAmount) === 0 },
  };
}
