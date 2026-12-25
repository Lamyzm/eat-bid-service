/**
 * @module 책임: 지난 공고 사실 port를 투찰 시각 한 문장과 공고·투찰 배치 한 문장으로 구현한다(ADR 0142, #1416). 회차 정의는 다음 값 계산이 쓰는 이번 달
 * 맞춤 시장(`ownMarketRevisions`)과 같다 — 다른 회차를 세면 앞으로 넣을 값과 지난 값이 다른 기준으로 나뉜다.
 */
import { canonicalDecimal, krw, Temporal, type BidRate } from "@eatbid/domain";
import { sql, type SQL } from "drizzle-orm";

import { bigintArrayLiteral } from "../../../../../../platform/database/sql-values";
import { transactionDatabase, type TransactionHandle } from "../../../../../../platform/database/unit-of-work";
import { kstMonth } from "../../../../domain/kst-month";
import { LEARNED_PICK_FLOOR_RATE } from "../../../../domain/learned-pick-table";
import { FLOOR_RELATIVE_RATIO_SCALE, floorRelativeRatio } from "../../../../domain/market-position-pick";
import type { AuctionReadDatabase } from "../../../../infrastructure/drizzle/drizzle-auction-reader";
import { COMPARABLE_BID, DRAWN_PLANNED_AMOUNT, FLOOR_RELATIVE_BID, ownMarketRevisions } from "../../../../infrastructure/drizzle/drizzle-market-round-reader";
import { bigintValue } from "../../../../infrastructure/drizzle/postgres-row-values";
import type { PastNoticeReader } from "../../application/past-splits";
import type { PastNotice, PastSubmission } from "../../domain/past-value-split";

type SubmissionRow = Readonly<{ auction_attempt_id: string; supplier_party_id: string; submitted_at: string | null }>;

type NoticeRow = Readonly<{
  auction_attempt_id: string;
  opened_month_kst: string;
  base_amount: string;
  planned_amount: string;
  account_parties: readonly string[];
  ratios: readonly string[] | null;
  /** 투찰마다 계정 업체면 그 업체, 아니면 빈 글자다. `ratios`와 같은 순서다. */
  owners: readonly string[] | null;
}>;

// 시각을 UTC 글자로 좁혀 받는다. driver의 시간 표현을 다룰 수 있는 파일은 `drizzle-auction-reader.ts` 하나다(AGENTS 17).
const UTC_INSTANT_FORMAT = 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"';

export class DrizzlePastNoticeReader implements PastNoticeReader {
  async submissions(snapshot: TransactionHandle, query: Parameters<PastNoticeReader["submissions"]>[1]): Promise<ReadonlyMap<bigint, readonly PastSubmission[]>> {
    const found = new Map<bigint, PastSubmission[]>();
    for (const row of await rowsOf<SubmissionRow>(snapshot, pastSubmissionsQuery(query))) {
      const auction = bigintValue(row.auction_attempt_id);
      const entry = {
        supplierPartyId: bigintValue(row.supplier_party_id),
        submittedAt: row.submitted_at === null ? null : Temporal.Instant.from(row.submitted_at),
      };
      const known = found.get(auction);
      if (known === undefined) found.set(auction, [entry]);
      else known.push(entry);
    }
    return found;
  }

  async notices(snapshot: TransactionHandle, query: Parameters<PastNoticeReader["notices"]>[1]): Promise<readonly PastNotice[]> {
    return (await rowsOf<NoticeRow>(snapshot, pastNoticesQuery(query))).map(noticeOf);
  }
}

async function rowsOf<Row>(snapshot: TransactionHandle, query: SQL): Promise<readonly Row[]> {
  const result = await (transactionDatabase(snapshot) as AuctionReadDatabase).execute(query);
  return Array.isArray(result) ? result as Row[] : [];
}

/** 업체가 같은 공고에 줄이 여럿이면(정정 전후 개정본) 가장 이른 투찰 시각이다. 앞 개정본에 넣은 때가 값을 받은 때다. */
export function pastSubmissionsQuery(query: Parameters<PastNoticeReader["submissions"]>[1]): SQL {
  return sql`
    select bid.auction_attempt_id::text as auction_attempt_id, bid.supplier_party_id::text as supplier_party_id,
           to_char(min(bid.submitted_at) at time zone 'utc', ${UTC_INSTANT_FORMAT}) as submitted_at
      from core.bid_submission bid
     where bid.supplier_party_id = any(${bigintArrayLiteral(query.supplierPartyIds)}::bigint[])
       and bid.auction_attempt_id = any(${bigintArrayLiteral(query.auctionAttemptIds)}::bigint[])
     group by bid.auction_attempt_id, bid.supplier_party_id`;
}

/**
 * 공고마다 투찰 배치를 한 번만 읽는다. 업체마다 따로 읽으면 함께 넣은 공고의 명단을 업체 수만큼 다시 읽는다.
 *
 * 투찰은 `lateral`로 공고 하나씩 묶는다. 조인한 뒤 `group by`로 묶으면 물은 기간의 투찰 전부를 한 번에 정렬해, 많이 넣는 업체의 열다섯 달에서는 50만 줄이
 * 된다(읽기 계획 검사 2026-12-25).
 */
export function pastNoticesQuery(query: Parameters<PastNoticeReader["notices"]>[1]): SQL {
  const parties = sql`${bigintArrayLiteral(query.supplierPartyIds)}::bigint[]`;
  const comparable = sql`filter (where ${COMPARABLE_BID})`;
  const byRate = sql`order by bid.bid_rate, bid.roster_ordinal`;
  return sql`
    with ${ownMarketRevisions({ ...query, floorRate: LEARNED_PICK_FLOOR_RATE as BidRate }, parties)}
    select latest.auction_attempt_id::text as auction_attempt_id,
           to_char(latest.opened_at at time zone 'Asia/Seoul', 'YYYY-MM') as opened_month_kst,
           round(latest.base_amount, 2)::text as base_amount, round(latest.planned_amount, 2)::text as planned_amount,
           roster.account_parties, roster.ratios, roster.owners
      from latest
      cross join lateral (
        select array_agg(distinct bid.supplier_party_id::text) filter (where bid.supplier_party_id = any(${parties})) as account_parties,
               array_agg(${FLOOR_RELATIVE_BID} ${byRate}) ${comparable} as ratios,
               array_agg(case when bid.supplier_party_id = any(${parties}) then bid.supplier_party_id::text else '' end ${byRate}) ${comparable} as owners
          from core.bid_submission bid
         where bid.auction_revision_id = latest.auction_revision_id
      ) roster
     where ${DRAWN_PLANNED_AMOUNT}
       -- 마지막 개정본에 계정의 투찰이 있어야 견줄 공고다. 앞 개정본에만 있던 투찰은 정정 전 기록이다.
       and roster.account_parties is not null`;
}

function noticeOf(row: NoticeRow): PastNotice {
  const owners = row.owners ?? [];
  return {
    auctionAttemptId: bigintValue(row.auction_attempt_id),
    openedMonth: kstMonth(row.opened_month_kst),
    baseAmount: krw(canonicalDecimal(row.base_amount, 2)),
    plannedAmount: krw(canonicalDecimal(row.planned_amount, 2)),
    accountParties: row.account_parties.map((party) => bigintValue(party)),
    bids: (row.ratios ?? []).map((ratio, index) => ({
      ratio: floorRelativeRatio(canonicalDecimal(ratio, FLOOR_RELATIVE_RATIO_SCALE)),
      supplierPartyId: owners[index] === undefined || owners[index] === "" ? null : bigintValue(owners[index]),
    })),
  };
}
