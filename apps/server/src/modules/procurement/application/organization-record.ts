/**
 * @module 책임: 학교 상세 `이 학교에서 내 성적`(`getMyOrganizationRecord`) — 기관 장부 줄을 사업장마다·공고마다 세는 use case를 소유한다(#933).
 *
 * 새 SQL을 두지 않고 기관 장부(`GetAuctionLedger`)를 그대로 센다. 따로 세면 같은 화면의 지난 공고 표와 "넣은 N·낙찰 N"이 다른 규칙으로
 * 갈린다(넣음 = 그 사업장 업체가 명단에 줄을 냄, 낙찰 = 장부의 낙찰자 판정).
 */
import { organizationAuctionLedgerMonths } from "@eatbid/contracts";
import { Effect } from "effect";

import type { AuctionLedgerFailure, AuctionLedgerRecord, GetAuctionLedger } from "./get-auction-ledger";

export interface OrganizationRecordBusiness {
  readonly registeredBusinessId: bigint;
  readonly linked: boolean;
  readonly enteredCount: number;
  readonly wonCount: number;
}

export interface MyOrganizationRecord {
  readonly asOf: AuctionLedgerRecord["asOf"];
  readonly calculationVersion: string;
  readonly window: AuctionLedgerRecord["window"];
  readonly roundSummaryBuildId: bigint | null;
  readonly businesses: readonly OrganizationRecordBusiness[];
  /** 공고 수다. 두 사업장이 같은 공고에 넣었으면 한 번이다. */
  readonly totals: { readonly enteredCount: number; readonly wonCount: number };
}

/** 장부 한 장을 사업장마다·공고마다 센다. 사업장 순서는 장부가 다룬 순서 그대로다. */
export function countOrganizationRecord(ledger: AuctionLedgerRecord): MyOrganizationRecord {
  const entered = new Set<bigint>();
  const won = new Set<bigint>();
  const byBusiness = new Map<bigint, { enteredCount: number; wonCount: number }>();
  for (const row of ledger.rows) {
    if (row.own === null) continue;
    const counts = byBusiness.get(row.registeredBusinessId) ?? { enteredCount: 0, wonCount: 0 };
    counts.enteredCount += 1;
    entered.add(row.auctionAttemptId);
    if (row.own.won) {
      counts.wonCount += 1;
      won.add(row.auctionAttemptId);
    }
    byBusiness.set(row.registeredBusinessId, counts);
  }
  return {
    asOf: ledger.asOf,
    calculationVersion: ledger.calculationVersion,
    window: ledger.window,
    roundSummaryBuildId: ledger.roundSummaryBuildId,
    businesses: ledger.businesses.map((business) => ({
      registeredBusinessId: business.registeredBusinessId,
      linked: business.linked,
      ...(byBusiness.get(business.registeredBusinessId) ?? { enteredCount: 0, wonCount: 0 }),
    })),
    totals: { enteredCount: entered.size, wonCount: won.size },
  };
}

export class GetMyOrganizationRecord {
  constructor(private readonly ledger: GetAuctionLedger) {}

  execute(input: { readonly workspaceId: bigint; readonly organizationId: bigint }): Effect.Effect<MyOrganizationRecord, AuctionLedgerFailure> {
    return this.ledger.execute({
      workspaceId: input.workspaceId,
      scope: { kind: "organization", organizationId: input.organizationId, months: organizationAuctionLedgerMonths, withWinner: false },
    }).pipe(Effect.map(countOrganizationRecord));
  }
}
