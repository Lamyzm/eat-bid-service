/**
 * @module 책임: 지역 값 목록의 재료 port를 지난 공고의 지역, 공고 묶음의 경쟁 투찰, 물은 공고의 지역 세 문장으로 구현한다(ADR 0147, #1434). 투찰을 배수로
 * 옮기는 식과 뺄 회차는 이번 달 맞춤 시장(`drizzle-market-round-reader.ts`)과 같다.
 */
import { canonicalDecimal, type Temporal } from "@eatbid/domain";
import { sql, type SQL } from "drizzle-orm";

import { latestRevisionOrder } from "../../../../../../platform/database/latest-revision-order";
import { bigintArrayLiteral } from "../../../../../../platform/database/sql-values";
import { supplierPartyOf } from "../../../../../../platform/database/supplier-party-of-number";
import type { TransactionHandle } from "../../../../../../platform/database/unit-of-work";
import { LEARNED_PICK_FLOOR_RATE } from "../../../../domain/learned-pick-table";
import { FLOOR_RELATIVE_RATIO_SCALE, floorRelativeRatio } from "../../../../domain/market-position-pick";
import { rowsOf } from "../../../../infrastructure/drizzle/drizzle-auction-ledger-reader";
import { COMPARABLE_BID, DRAWN_PLANNED_AMOUNT, FLOOR_RELATIVE_BID, marketRevisionCondition } from "../../../../infrastructure/drizzle/drizzle-market-round-reader";
import { ELIGIBILITY_AREA_ROLE, eligibilityAreaCodeCte, eligibilitySidoCte } from "../../../../infrastructure/drizzle/eligibility-area-sql";
import { bigintValue } from "../../../../infrastructure/drizzle/postgres-row-values";
import type { AreaListReader } from "../../application/area-value-lists";
import type { ListArea } from "../../domain/area-value-list";

type AreaRow = Readonly<{ auction_attempt_id: string; area_id: string | null; sido_id: string | null }>;
type RoundRow = Readonly<{ auction_attempt_id: string; opened_month_kst: string; competitor_ratios: readonly string[] | null }>;

interface OpenedWindow {
  readonly openedFrom: Temporal.Instant;
  readonly openedBefore: Temporal.Instant;
}

export class DrizzleAreaListReader implements AreaListReader {
  async notices(snapshot: TransactionHandle, window: OpenedWindow): Promise<Awaited<ReturnType<AreaListReader["notices"]>>> {
    return (await rowsOf<AreaRow>(snapshot, areaNoticesQuery(window)))
      .map((row) => ({ auctionAttemptId: bigintValue(row.auction_attempt_id), area: areaOf(row) }));
  }

  async rounds(snapshot: TransactionHandle, query: Parameters<AreaListReader["rounds"]>[1]): Promise<Awaited<ReturnType<AreaListReader["rounds"]>>> {
    return (await rowsOf<RoundRow>(snapshot, areaRoundsQuery(query))).map((row) => ({
      auctionAttemptId: bigintValue(row.auction_attempt_id),
      openedMonthKst: row.opened_month_kst,
      competitorRatios: (row.competitor_ratios ?? []).map((ratio) => floorRelativeRatio(canonicalDecimal(ratio, FLOOR_RELATIVE_RATIO_SCALE))),
    }));
  }

  async areasOf(snapshot: TransactionHandle, auctionAttemptIds: readonly bigint[]): Promise<ReadonlyMap<bigint, ListArea>> {
    const rows = await rowsOf<AreaRow>(snapshot, auctionAreasQuery(auctionAttemptIds));
    return new Map(rows.flatMap((row) => {
      const area = areaOf(row);
      return area === null ? [] : [[bigintValue(row.auction_attempt_id), area] as const];
    }));
  }
}

/** 시도 `전체` 코드가 없는 지역은 넓힐 묶음을 몰라 지역을 모르는 공고로 본다. */
function areaOf(row: AreaRow): ListArea | null {
  return row.area_id === null || row.sido_id === null ? null : { areaId: bigintValue(row.area_id), sidoId: bigintValue(row.sido_id) };
}

/** 창 안에서 개찰한 하한 90% 공고의 최신 개정본이다. 이번 달 맞춤의 시장과 같은 조건이고 업체로 좁히지 않는다. */
function openedRevisions(window: OpenedWindow, narrowed: SQL = sql``): SQL {
  return sql`
    latest as materialized (
      select distinct on (revision.auction_attempt_id)
             revision.auction_attempt_id, revision.auction_revision_id, revision.base_amount, revision.planned_amount, revision.floor_rate, revision.opened_at
        from core.auction_revision revision
       where ${marketRevisionCondition({ ...window, floorRate: LEARNED_PICK_FLOOR_RATE })}
         ${narrowed}
       order by revision.auction_attempt_id, ${latestRevisionOrder("revision")}
    )`;
}

/** 개정본의 제한지역 가운데 코드가 가장 앞선 하나와 그 시도다. 여러 지역에 걸친 공고도 한 묶음에만 센다. */
function firstArea(revision: SQL): SQL {
  return sql`
    left join lateral (
      select code.code_value_id as area_id, sido.code_value_id as sido_id
        from core.auction_revision_code_value link
        join eligibility_area_code code on code.code_value_id = link.code_value_id
        left join eligibility_sido sido on sido.sido_prefix = code.sido_prefix
       where link.auction_revision_id = ${revision}
         and link.role = ${ELIGIBILITY_AREA_ROLE}
       order by code.code
       limit 1
    ) area on true`;
}

/** 창 안 전국 공고의 지역을 한 번에 읽는다. 서버가 뜬 뒤와 달이 바뀐 뒤 처음 한 번이다. */
// @plan-waiver seq-scan core.auction_revision owner=#1434 reason="개찰 시각만으로 찾는 색인이 없다. 서버가 뜬 뒤와 달이 바뀐 뒤 한 번 읽고 화면 경로가 아니라 색인을 더하지 않았다(운영 2.3초)" moveTrigger="운영 평균 3초를 넘거나 받기 요청이 이 읽기를 기다리는 일이 잦으면 색인을 더하거나 달마다 한 번 mart로 옮김(docs/operations/read-plan-check.md)"
// @plan-waiver large-sort owner=#1434 reason="창 안 개정본에서 공고마다 최신본을 고르는 정렬이다(고른 공고 32,740건, 위와 같은 한 번 읽기)" moveTrigger="운영 평균 3초를 넘으면 달마다 한 번 mart로 옮김(docs/operations/read-plan-check.md)"
export function areaNoticesQuery(window: OpenedWindow): SQL {
  return sql`
    with ${eligibilityAreaCodeCte()}, ${eligibilitySidoCte()}, ${openedRevisions(window)}
    select latest.auction_attempt_id::text as auction_attempt_id, area.area_id::text as area_id, area.sido_id::text as sido_id
      from latest
      ${firstArea(sql`latest.auction_revision_id`)}
     where ${DRAWN_PLANNED_AMOUNT}`;
}

/** 물은 공고의 지역이다. 아직 개찰하지 않은 공고라 창과 하한율로 거르지 않는다. */
export function auctionAreasQuery(auctionAttemptIds: readonly bigint[]): SQL {
  return sql`
    with ${eligibilityAreaCodeCte()}, ${eligibilitySidoCte()}, latest as materialized (
      select distinct on (revision.auction_attempt_id) revision.auction_attempt_id, revision.auction_revision_id
        from core.auction_revision revision
       where revision.auction_attempt_id = any(${bigintArrayLiteral(auctionAttemptIds)}::bigint[])
       order by revision.auction_attempt_id, ${latestRevisionOrder("revision")}
    )
    select latest.auction_attempt_id::text as auction_attempt_id, area.area_id::text as area_id, area.sido_id::text as sido_id
      from latest
      ${firstArea(sql`latest.auction_revision_id`)}`;
}

/**
 * 우리가 값을 준 사업장의 투찰(`given`)은 배치에서 뺀다. 그 투찰만 있던 공고도 회차로 센다 — 경쟁이 없던 공고다.
 * 투찰은 `lateral`로 공고 하나씩 묶는다. 조인한 뒤 묶으면 공고 3,000건의 투찰을 한 번에 정렬한다.
 */
export function areaRoundsQuery(query: Parameters<AreaListReader["rounds"]>[1]): SQL {
  const auctions = sql`${bigintArrayLiteral(query.auctionAttemptIds)}::bigint[]`;
  return sql`
    with ${openedRevisions(query, sql`and revision.auction_attempt_id = any(${auctions})`)}, given as materialized (
      select assignment.auction_attempt_id, array_agg(distinct party.supplier_party_id) as parties
        from app.value_split_assignment assignment
        join app.registered_business registration on registration.registered_business_id = assignment.registered_business_id
        join lateral ${supplierPartyOf(sql`registration.business_number`)} party on true
       where assignment.auction_attempt_id = any(${auctions})
         and party.supplier_party_id is not null
       group by assignment.auction_attempt_id
    )
    select latest.auction_attempt_id::text as auction_attempt_id,
           to_char(latest.opened_at at time zone 'Asia/Seoul', 'YYYY-MM') as opened_month_kst,
           roster.competitor_ratios
      from latest
      left join given on given.auction_attempt_id = latest.auction_attempt_id
      cross join lateral (
        select count(*) as bids,
               array_agg(${FLOOR_RELATIVE_BID} order by bid.bid_rate, bid.roster_ordinal)
                 filter (where ${COMPARABLE_BID} and not (bid.supplier_party_id = any(coalesce(given.parties, '{}'::bigint[])))) as competitor_ratios
          from core.bid_submission bid
         where bid.auction_revision_id = latest.auction_revision_id
      ) roster
     where ${DRAWN_PLANNED_AMOUNT}
       and roster.bids > 0`;
}
