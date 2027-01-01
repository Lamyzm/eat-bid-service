/**
 * @module 책임: 지난 공고 port를 공고·투찰 배치 한 문장과 재생 성적의 값 목록 한 문장으로 구현한다(ADR 0148 결정 9, #1571). 회차 정의는 다음 값 계산이
 * 쓰는 이번 달 맞춤 시장(`ownMarketRevisions`)과 같다 — 다른 회차를 세면 앞으로 넣을 값과 지난 값이 다른 기준으로 정해진다.
 */
import { canonicalDecimal, krw } from "@eatbid/domain";
import { sql, type SQL } from "drizzle-orm";

import { latestRevisionOrder } from "../../../../../../platform/database/latest-revision-order";
import { bigintArrayLiteral } from "../../../../../../platform/database/sql-values";
import { transactionDatabase, type TransactionHandle } from "../../../../../../platform/database/unit-of-work";
import type { LongComputation } from "../../../../../../platform/event-loop/long-computation";
import { LEARNED_PICK_FLOOR_RATE } from "../../../../domain/learned-pick-table";
import { FLOOR_RELATIVE_RATIO_SCALE, floorRelativeRatio } from "../../../../domain/market-position-pick";
import type { AuctionReadDatabase } from "../../../../infrastructure/drizzle/drizzle-auction-reader";
import { COMPARABLE_BID, DRAWN_PLANNED_AMOUNT, FLOOR_RELATIVE_BID } from "../../../../infrastructure/drizzle/drizzle-market-round-reader";
import { bigintValue } from "../../../../infrastructure/drizzle/postgres-row-values";
import type { PastNoticeReader } from "../../application/past-splits";
import type { PastNotice } from "../../domain/past-value-split";

type NoticeRow = Readonly<{
  auction_attempt_id: string;
  base_amount: string;
  planned_amount: string;
  entered_parties: readonly string[] | null;
  ratios: readonly string[] | null;
  /** 투찰마다 물은 업체면 그 업체, 아니면 빈 글자다. `ratios`와 같은 순서다. */
  owners: readonly string[] | null;
}>;

type ListRow = Readonly<{ auction_attempt_id: string; supplier_party_id: string; ticket_multiples: readonly number[] }>;

export class DrizzlePastNoticeReader implements PastNoticeReader {
  async notices(snapshot: TransactionHandle, query: Parameters<PastNoticeReader["notices"]>[1], work: LongComputation): Promise<readonly PastNotice[]> {
    return work.map(await rowsOf<NoticeRow>(snapshot, pastNoticesQuery(query)), noticeOf);
  }

  async lists(snapshot: TransactionHandle, query: Parameters<PastNoticeReader["lists"]>[1], work: LongComputation): ReturnType<PastNoticeReader["lists"]> {
    const found = new Map<bigint, Map<bigint, readonly number[]>>();
    for (const row of await rowsOf<ListRow>(snapshot, pastListsQuery(query))) {
      if (work.due()) await work.turn();
      const auctionAttemptId = bigintValue(row.auction_attempt_id);
      const byFirm = found.get(auctionAttemptId) ?? new Map<bigint, readonly number[]>();
      byFirm.set(bigintValue(row.supplier_party_id), row.ticket_multiples);
      found.set(auctionAttemptId, byFirm);
    }
    return found;
  }
}

async function rowsOf<Row>(snapshot: TransactionHandle, query: SQL): Promise<readonly Row[]> {
  const result = await (transactionDatabase(snapshot) as AuctionReadDatabase).execute(query);
  return Array.isArray(result) ? result as Row[] : [];
}

/**
 * 공고마다 투찰 배치를 한 번만 읽는다. 업체마다 따로 읽으면 함께 넣은 공고의 명단을 업체 수만큼 다시 읽는다.
 *
 * 투찰은 `lateral`로 공고 하나씩 묶는다. 조인한 뒤 `group by`로 묶으면 물은 공고의 투찰 전부를 한 번에 정렬해, 많이 넣는 업체의 열다섯 달에서는 50만 줄이
 * 된다(읽기 계획 검사 2026-12-25).
 *
 * 투찰 명단이 아직 없는 공고는 내지 않는다. 내면 아무도 넣지 않은 공고로 읽혀, 명단이 들어온 뒤에도 값이 없는 답이 보관함에 남는다.
 */
export function pastNoticesQuery(query: Parameters<PastNoticeReader["notices"]>[1]): SQL {
  const parties = sql`${bigintArrayLiteral(query.supplierPartyIds)}::bigint[]`;
  const comparable = sql`filter (where ${COMPARABLE_BID})`;
  const byRate = sql`order by bid.bid_rate, bid.roster_ordinal`;
  return sql`
    with latest as (
      select distinct on (revision.auction_attempt_id)
             revision.auction_attempt_id, revision.auction_revision_id, revision.base_amount, revision.planned_amount, revision.floor_rate
        from core.auction_revision revision
       where revision.auction_attempt_id = any(${bigintArrayLiteral(query.auctionAttemptIds)}::bigint[])
         and revision.planned_amount is not null
         and revision.base_amount > 0
         and revision.floor_rate = ${LEARNED_PICK_FLOOR_RATE}::numeric
       order by revision.auction_attempt_id, ${latestRevisionOrder("revision")}
    )
    select latest.auction_attempt_id::text as auction_attempt_id,
           round(latest.base_amount, 2)::text as base_amount, round(latest.planned_amount, 2)::text as planned_amount,
           roster.entered_parties, roster.ratios, roster.owners
      from latest
      cross join lateral (
        select count(*) as bid_count,
               array_agg(distinct bid.supplier_party_id::text) filter (where bid.supplier_party_id = any(${parties})) as entered_parties,
               array_agg(${FLOOR_RELATIVE_BID} ${byRate}) ${comparable} as ratios,
               array_agg(case when bid.supplier_party_id = any(${parties}) then bid.supplier_party_id::text else '' end ${byRate}) ${comparable} as owners
          from core.bid_submission bid
         where bid.auction_revision_id = latest.auction_revision_id
      ) roster
     where roster.bid_count > 0 and ${DRAWN_PLANNED_AMOUNT}`;
}

/** 재생 성적의 K2 줄에서 값 목록만 읽는다. PK(build, 업체, 공고, 모델)로 닿는다. */
export function pastListsQuery(query: Parameters<PastNoticeReader["lists"]>[1]): SQL {
  return sql`
    select round.auction_attempt_id::text as auction_attempt_id, round.supplier_party_id::text as supplier_party_id, round.ticket_multiples
      from mart.value_model_score_round round
     where round.build_id = ${query.scoreBuildId}::bigint
       and round.supplier_party_id = any(${bigintArrayLiteral(query.supplierPartyIds)}::bigint[])
       and round.auction_attempt_id = any(${bigintArrayLiteral(query.auctionAttemptIds)}::bigint[])
       and round.model_id = 'k2'
       and round.ticket_multiples is not null`;
}

function noticeOf(row: NoticeRow): PastNotice {
  const owners = row.owners ?? [];
  return {
    auctionAttemptId: bigintValue(row.auction_attempt_id),
    baseAmount: krw(canonicalDecimal(row.base_amount, 2)),
    plannedAmount: krw(canonicalDecimal(row.planned_amount, 2)),
    enteredParties: (row.entered_parties ?? []).map((party) => bigintValue(party)),
    bids: (row.ratios ?? []).map((ratio, index) => ({
      ratio: floorRelativeRatio(canonicalDecimal(ratio, FLOOR_RELATIVE_RATIO_SCALE)),
      supplierPartyId: owners[index] === undefined || owners[index] === "" ? null : bigintValue(owners[index]),
    })),
  };
}
