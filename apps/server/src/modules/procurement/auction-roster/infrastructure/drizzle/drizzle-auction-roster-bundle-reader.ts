/**
 * @module 책임: 여러 공고의 명단 port를 회차 요약의 공고 PK에서 출발해 그 개정본의 명단을 (개정본, 개찰 시각) 등호로 붙이는 SQL 하나와 build 계보
 * 읽기로 구현한다(#1245).
 *
 * 공고는 회차 요약이 고른 개정본을 읽는다. 하루 개찰과 홈처럼 build 뒤의 수집까지 읽은 숫자와 같은 개정본이다(ADR 0139). 학교 회차 목록은 활성 build만
 * 읽으므로 build 뒤에 들어온 공고는 그 목록보다 새 개정본일 수 있다. 명단 줄은 공고마다 json으로 묶어 한 문장에 싣는다. 공고 하나씩 읽으면 공고 수만큼
 * 문장이 는다.
 */
import { sql, type SQL } from "drizzle-orm";

import { roundSummaryRelation, type RoundSummaryRelation } from "../../../../../platform/database/round-summary/round-summary-relation";
import { readRoundSummarySource } from "../../../../../platform/database/round-summary/round-summary-source";
import { bigintArrayLiteral } from "../../../../../platform/database/sql-values";
import { postgresInstant, type AuctionReadDatabase } from "../../../infrastructure/drizzle/drizzle-auction-reader";
import { usableRate } from "../../../infrastructure/drizzle/drizzle-auction-ledger-reader";
import { ORG_ROUND_SUMMARY, readActiveMartBuildLineage } from "../../../infrastructure/drizzle/drizzle-mart-build-reader";
import { bigintValue, moneyValue, observedBidRateValue, observedLabel } from "../../../infrastructure/drizzle/postgres-row-values";
import type { AuctionRosterBundleRead, AuctionRosterBundleReader } from "../../application/auction-roster-bundle-reader";

type PostgresTimestamp = Parameters<typeof postgresInstant>[0];

type BundleRow = Readonly<{
  auction_attempt_id: string | bigint;
  opened_at: PostgresTimestamp;
  base_amount: string;
  planned_amount: string | null;
  currency: string;
  roster_observed: boolean;
  rows: readonly {
    supplier_party_id: string;
    name: string | null;
    amount: string | null;
    bid_rate: string | null;
    rank: number | null;
    submitted_at: string | null;
  }[] | null;
}>;

export function auctionRosterBundleQuery(rounds: RoundSummaryRelation, auctionAttemptIds: readonly bigint[]): SQL {
  return sql`
    with picked as (
      select summary.auction_attempt_id, summary.auction_revision_id, summary.opened_at, summary.base_amount,
             -- 예정가격 0은 eaT가 추첨 전·유찰 회차에 보내는 값이라 금액이 아니다. 모름으로 읽는다(장부와 같다).
             nullif(summary.planned_amount, 0) as planned_amount, summary.currency,
             revision.roster_submission_count is not null as roster_observed
        from ${rounds.rows} summary
        join core.auction_revision revision on revision.auction_revision_id = summary.auction_revision_id
       where summary.auction_attempt_id = any(${bigintArrayLiteral(auctionAttemptIds)}::bigint[])
         and summary.quarantine_reason is null
    )
    select picked.auction_attempt_id, picked.opened_at, picked.base_amount::text as base_amount,
           picked.planned_amount::text as planned_amount, picked.currency, picked.roster_observed, roster.rows
      from picked
      left join lateral (
        select json_agg(json_build_object(
                 'supplier_party_id', bid.supplier_party_id::text,
                 'name', bid.supplier_label,
                 'amount', bid.effective_amount::text,
                 -- 원천 자리표시자 투찰률(0·200 넘음)은 값이 아니라 null로 싣는다(장부의 usableRate).
                 'bid_rate', case when ${usableRate(sql`bid`)} then bid.bid_rate::text end,
                 'rank', bid.rank,
                 'submitted_at', bid.submitted_at
               ) order by bid.roster_ordinal) as rows
          from core.bid_submission bid
         where bid.auction_revision_id = picked.auction_revision_id
           and bid.opened_at = picked.opened_at
      ) roster on picked.opened_at is not null`;
}

export interface AuctionRosterBundleDatabase {
  transaction<T>(
    work: (transaction: AuctionReadDatabase) => Promise<T>,
    config: { readonly isolationLevel: "repeatable read"; readonly accessMode: "read only" },
  ): Promise<T>;
}

export class DrizzleAuctionRosterBundleReader implements AuctionRosterBundleReader {
  constructor(private readonly database: AuctionRosterBundleDatabase) {}

  /** 계보, 회차 요약 기준, 명단을 한 스냅샷에서 읽는다. 문장 사이에 build가 바뀌면 다른 build의 명단에 앞 build의 계보를 붙이게 된다. */
  async readRosters(auctionAttemptIds: readonly bigint[]): ReturnType<AuctionRosterBundleReader["readRosters"]> {
    return this.database.transaction((snapshot) => rostersIn(snapshot, auctionAttemptIds), { isolationLevel: "repeatable read", accessMode: "read only" });
  }
}

async function rostersIn(snapshot: AuctionReadDatabase, auctionAttemptIds: readonly bigint[]): ReturnType<AuctionRosterBundleReader["readRosters"]> {
  const lineage = await readActiveMartBuildLineage(snapshot, ORG_ROUND_SUMMARY);
  if (auctionAttemptIds.length === 0) return { rosters: [], lineage };
  const source = await readRoundSummarySource(snapshot);
  if (source === null) return { rosters: [], lineage };
  const result = await snapshot.execute(auctionRosterBundleQuery(roundSummaryRelation(source), auctionAttemptIds));
  const rows = Array.isArray(result) ? result as BundleRow[] : [];
  return {
    lineage,
    rosters: rows.map((row): AuctionRosterBundleRead => ({
      auctionAttemptId: bigintValue(row.auction_attempt_id),
      openedAt: postgresInstant(row.opened_at),
      baseAmount: moneyValue(row.base_amount, row.currency, true),
      plannedAmount: moneyValue(row.planned_amount, row.currency, false),
      rosterObserved: row.roster_observed,
      rows: (row.rows ?? []).map((bid) => ({
        supplierPartyId: bigintValue(bid.supplier_party_id),
        name: observedLabel(bid.name),
        submittedAmount: moneyValue(bid.amount, row.currency, false),
        bidRate: observedBidRateValue(bid.bid_rate),
        rank: bid.rank,
        submittedAt: postgresInstant(bid.submitted_at),
      })),
    })),
  };
}
