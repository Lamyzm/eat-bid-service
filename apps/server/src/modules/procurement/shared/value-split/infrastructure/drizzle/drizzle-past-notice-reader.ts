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
import { ownMarketRevisions } from "../../../../infrastructure/drizzle/drizzle-market-round-reader";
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

/** 공고마다 투찰 배치를 한 번만 읽는다. 업체마다 따로 읽으면 함께 넣은 공고의 명단을 업체 수만큼 다시 읽는다. */
export function pastNoticesQuery(query: Parameters<PastNoticeReader["notices"]>[1]): SQL {
  const parties = sql`${bigintArrayLiteral(query.supplierPartyIds)}::bigint[]`;
  const comparable = sql`filter (where bid.bid_rate > 0 and bid.bid_rate < 200)`;
  const byRate = sql`order by bid.bid_rate, bid.roster_ordinal`;
  return sql`
    with ${ownMarketRevisions({ ...query, floorRate: LEARNED_PICK_FLOOR_RATE as BidRate }, parties)}
    select latest.auction_attempt_id::text as auction_attempt_id,
           to_char(latest.opened_at at time zone 'Asia/Seoul', 'YYYY-MM') as opened_month_kst,
           round(latest.base_amount, 2)::text as base_amount, round(latest.planned_amount, 2)::text as planned_amount,
           array_agg(distinct bid.supplier_party_id::text) filter (where bid.supplier_party_id = any(${parties})) as account_parties,
           array_agg(round((bid.bid_rate / latest.floor_rate) * (latest.planned_amount / latest.base_amount),
                           ${FLOOR_RELATIVE_RATIO_SCALE}::int)::text ${byRate}) ${comparable} as ratios,
           array_agg(case when bid.supplier_party_id = any(${parties}) then bid.supplier_party_id::text else '' end ${byRate}) ${comparable} as owners
      from latest
      join core.bid_submission bid on bid.auction_revision_id = latest.auction_revision_id
     where latest.planned_amount / latest.base_amount between 0.969 and 1.031
     group by latest.auction_attempt_id, latest.auction_revision_id, latest.opened_at, latest.base_amount, latest.planned_amount
    having bool_or(bid.supplier_party_id = any(${parties}))`;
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
