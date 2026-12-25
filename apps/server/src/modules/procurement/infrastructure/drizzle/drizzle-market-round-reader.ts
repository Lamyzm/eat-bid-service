/**
 * @module 책임: 최근 3개월 맞춤의 시장 공고 port를 호출자가 연 읽기 스냅샷 위의 집합 SQL 한 번으로 구현한다.
 *
 * 정의는 분석 스크립트 `tools/m1/revalidate-2026-10/sql/10-market-rounds-2026-06-09.sql`과 같다 — 창 안 그 하한율의 회차마다
 * 가장 늦게 관측한 revision을 고르고, 그 revision에 등록 사업자의 투찰이 있으면 나머지 투찰을 경쟁 배치로 낸다. 정의가 갈리면
 * 검증 수치가 이 계산의 근거가 되지 못한다.
 */
import { sql, type SQL } from "drizzle-orm";
import { latestRevisionOrder } from "../../../../platform/database/latest-revision-order";
import { canonicalDecimal } from "@eatbid/domain";
import type { FirmMarketRound, MarketRoundQuery, MarketRoundReader } from "../../application/market-round-reader";
import { traitColumns, traitsOf, type TraitColumns } from "./drizzle-segment-market-reader";
import { FLOOR_RELATIVE_RATIO_SCALE, floorRelativeRatio, type MarketRound } from "../../domain/market-position-pick";
import { bigintArrayLiteral } from "../../../../platform/database/sql-values";
import { transactionDatabase, type TransactionHandle } from "../../../../platform/database/unit-of-work";
import type { AuctionReadDatabase } from "./drizzle-auction-reader";
import { bigintValue } from "./postgres-row-values";

function partyArray(supplierPartyIds: readonly bigint[]): SQL {
  return sql`${bigintArrayLiteral(supplierPartyIds)}::bigint[]`;
}

type MarketRoundRow = Readonly<{
  auction_attempt_id: string | bigint;
  competitor_ratios: readonly string[] | null;
}>;

/** 시장 회차로 세는 개정본의 조건이다: 창 안에서 개찰했고, 예정가격과 기초금액이 있고, 그 하한율이다. 지역 값 목록의 재료도 이 조건을 쓴다(ADR 0147). `revision` 별칭 위에 선다. */
export function marketRevisionCondition(query: Pick<MarketRoundQuery, "openedFrom" | "openedBefore"> & { readonly floorRate: string }): SQL {
  return sql`revision.opened_at >= ${query.openedFrom.toString()}::timestamptz
         and revision.opened_at < ${query.openedBefore.toString()}::timestamptz
         and revision.planned_amount is not null
         and revision.base_amount > 0
         and revision.floor_rate = ${query.floorRate}::numeric`;
}

/**
 * 등록 사업자 시장의 회차 정의(`own`, `latest` CTE)다. 매달 맞춤과 아침 습관 맞춤이 같은 시장을 보도록 한곳에 둔다 — 둘이
 * 다른 회차를 세면 두 방법의 성적을 같은 공고에 대어 볼 수 없다. 우리 투찰이 마지막 revision에 있는지는 호출자가 `having`으로 본다.
 */
export function ownMarketRevisions(query: MarketRoundQuery, parties: SQL = partyArray(query.supplierPartyIds)): SQL {
  const from = query.openedFrom.toString();
  const before = query.openedBefore.toString();
  return sql`
    own as (
      -- (업체, 개찰 시각) 색인으로 먼저 좁힌다. 회차 전체를 훑고 나서 업체를 고르면 창 안의 모든 투찰을 읽는다.
      select distinct own_bid.auction_attempt_id
        from core.bid_submission own_bid
       where own_bid.supplier_party_id = any(${parties})
         and own_bid.opened_at >= ${from}::timestamptz
         and own_bid.opened_at < ${before}::timestamptz
    ), latest as (
      select distinct on (revision.auction_attempt_id)
             revision.auction_attempt_id, revision.auction_revision_id,
             revision.base_amount, revision.planned_amount, revision.floor_rate,
             revision.opened_at, revision.deadline_at
        from core.auction_revision revision
        join own on own.auction_attempt_id = revision.auction_attempt_id
       where ${marketRevisionCondition(query)}
       -- 최신은 관측 번호 순이다(latest-revision-order.ts). 번호 순으로 고르면 2026-09 시장 공고가 크게 빠졌다.
       order by revision.auction_attempt_id, ${latestRevisionOrder("revision")}
    )`;
}

/**
 * 투찰률(예정가격 대비 %)을 하한 기준액 대비로 옮긴다: x = 투찰률 ÷ 하한율 × 예정가격 ÷ 기초금액. 실격 투찰의 금액 열은
 * 자리표시자라 쓰지 않고 투찰률로 계산한다(실험 기록 §2). 아래 세 식은 `latest`·`bid` 별칭 위에 서고, 지난 값 나누기도 같은 식을 쓴다.
 */
export const FLOOR_RELATIVE_BID = sql`round((bid.bid_rate / latest.floor_rate) * (latest.planned_amount / latest.base_amount), ${FLOOR_RELATIVE_RATIO_SCALE}::int)::text`;
/** 견줄 수 있는 투찰이다. 원본의 0과 200 이상은 잘못 적힌 투찰률이다. */
export const COMPARABLE_BID = sql`bid.bid_rate > 0 and bid.bid_rate < 200`;
/** 예정가격이 기초금액 ±3.1% 밖이면 추첨 장치 밖의 값이라 뺀다. */
export const DRAWN_PLANNED_AMOUNT = sql`latest.planned_amount / latest.base_amount between 0.969 and 1.031`;

export function marketRoundQuery(query: MarketRoundQuery, parties: SQL = partyArray(query.supplierPartyIds)): SQL {
  return sql`
    with ${ownMarketRevisions(query, parties)}
    select latest.auction_attempt_id,
           array_agg(${FLOOR_RELATIVE_BID}
                     order by bid.bid_rate, bid.roster_ordinal)
             filter (where not (bid.supplier_party_id = any(${parties}))
                       and ${COMPARABLE_BID}) as competitor_ratios
      from latest
      join core.bid_submission bid on bid.auction_revision_id = latest.auction_revision_id
     where ${DRAWN_PLANNED_AMOUNT}
     group by latest.auction_attempt_id
    -- 마지막 revision에 우리 투찰이 있어야 그 회차가 우리 시장이다. 앞 revision에만 있던 투찰은 정정 전 기록이다.
    having bool_or(bid.supplier_party_id = any(${parties}))
     order by latest.auction_attempt_id
  `;
}

/**
 * 업체마다 따로 본 시장을 한 문장으로 읽는다. 업체 하나를 `marketRoundQuery`에 넣은 계획을 `lateral`로 업체마다 돌린다 — 업체 묶음을 한 집합
 * 질의로 합치면 결과는 같아도 계획이 바뀌어 운영 DB에서 4배 느려졌다(2026-12-17, 업체 3곳 159ms → 625ms, `lateral` 160ms, #1046).
 */
export function marketRoundsByFirmQuery(query: MarketRoundQuery): SQL {
  return sql`
    select firm.supplier_party_id::text as supplier_party_id, market.auction_attempt_id, market.competitor_ratios,
           market.opened_month_kst, market.base_amount, market.organization_key, market.eligibility_area_key, market.location_key
      from unnest(${partyArray(query.supplierPartyIds)}) as firm(supplier_party_id)
      cross join lateral (${firmMarketRoundQuery(query, sql`array[firm.supplier_party_id]`)}) as market
     order by firm.supplier_party_id, market.auction_attempt_id
  `;
}

/**
 * `marketRoundQuery`와 같은 회차·같은 경쟁 배치에 V6가 쓰는 개찰 KST 달과 특징 열(ADR 0122 결정 2·5)을 붙인다. 업체마다 B0 시장을 읽는 김에
 * 함께 실어 V6가 같은 회차를 다시 읽지 않게 한다(ADR 0124, #1004). 특징 열은 회차마다 코드 다리 몇 줄을 더 읽을 뿐이다.
 */
function firmMarketRoundQuery(query: MarketRoundQuery, parties: SQL): SQL {
  return sql`
    with ${ownMarketRevisions(query, parties)}
    select latest.auction_attempt_id,
           to_char(latest.opened_at at time zone 'Asia/Seoul', 'YYYY-MM') as opened_month_kst,
           round(latest.base_amount, 2)::text as base_amount,
           ${traitColumns(sql`latest.auction_revision_id`)},
           array_agg(${FLOOR_RELATIVE_BID}
                     order by bid.bid_rate, bid.roster_ordinal)
             filter (where not (bid.supplier_party_id = any(${parties}))
                       and ${COMPARABLE_BID}) as competitor_ratios
      from latest
      join core.bid_submission bid on bid.auction_revision_id = latest.auction_revision_id
     where ${DRAWN_PLANNED_AMOUNT}
     group by latest.auction_attempt_id, latest.auction_revision_id, latest.base_amount, latest.opened_at
    having bool_or(bid.supplier_party_id = any(${parties}))
     order by latest.auction_attempt_id
  `;
}

function roundOf(row: MarketRoundRow): MarketRound {
  return {
    competitorRatios: (row.competitor_ratios ?? []).map((ratio) =>
      floorRelativeRatio(canonicalDecimal(ratio, FLOOR_RELATIVE_RATIO_SCALE))),
  };
}

export class DrizzleMarketRoundReader implements MarketRoundReader {
  async findRounds(snapshot: TransactionHandle, query: MarketRoundQuery): Promise<readonly MarketRound[]> {
    // 빈 목록으로 `any('{}')`를 던지면 한 행도 안 맞는 스캔을 돈다. 사업자가 없으면 시장도 없다.
    if (query.supplierPartyIds.length === 0) return [];
    const database = transactionDatabase(snapshot) as AuctionReadDatabase;
    const result = await database.execute(marketRoundQuery(query));
    const rows = Array.isArray(result) ? result as MarketRoundRow[] : [];
    return rows.map(roundOf);
  }

  async findRoundsByFirm(snapshot: TransactionHandle, query: MarketRoundQuery): Promise<ReadonlyMap<bigint, readonly FirmMarketRound[]>> {
    // 시장이 빈 업체도 빈 목록으로 답한다. 빠진 열쇠를 "읽지 못함"과 헷갈리지 않게 한다.
    const byFirm = new Map<bigint, FirmMarketRound[]>(query.supplierPartyIds.map((id) => [id, []]));
    if (query.supplierPartyIds.length === 0) return byFirm;
    const database = transactionDatabase(snapshot) as AuctionReadDatabase;
    const result = await database.execute(marketRoundsByFirmQuery(query));
    const rows = Array.isArray(result)
      ? result as (MarketRoundRow & TraitColumns & { supplier_party_id: string; opened_month_kst: string })[]
      : [];
    for (const row of rows) {
      byFirm.get(bigintValue(row.supplier_party_id))?.push({
        ...roundOf(row),
        auctionAttemptId: bigintValue(row.auction_attempt_id),
        openedMonthKst: row.opened_month_kst,
        traits: traitsOf(row),
      });
    }
    return byFirm;
  }
}
