/**
 * @module 책임: 값 모델 V6의 읽기 port를 호출자가 연 읽기 스냅샷 위의 집합 SQL로 구현한다 — 업체 자기 공고(B0와 같은 `own`·`latest`
 * 정의)에 특징을 붙이고, 같은 창 전국 공고의 참여 수를 무리별로 한 번에 모으고, 대상 공고의 특징을 읽는다.
 *
 * 정의는 실험실 자료 받기(`stage1-harness/pull/pull_all.py`의 FEATURES, `national-variants/scripts/pull_national.py`)와 같다.
 * 무리 표지는 코드 문자열이 아니라 코드 값 번호 묶음으로 만든다(AGENTS 2). 한 역할의 코드 값 번호와 코드는 일대일이라 실험실의 코드
 * 문자열 무리와 같은 공고들이 같은 무리가 된다.
 */
import { canonicalDecimal, krw, type Money } from "@eatbid/domain";
import { sql, type SQL } from "drizzle-orm";

import { latestRevisionOrder } from "../../../../platform/database/latest-revision-order";
import { bigintArrayLiteral } from "../../../../platform/database/sql-values";
import { transactionDatabase, type TransactionHandle } from "../../../../platform/database/unit-of-work";
import type { SegmentMarketReader, SegmentTarget, SegmentWindowQuery } from "../../application/segment-market-reader";
import { FLOOR_RELATIVE_RATIO_SCALE, floorRelativeRatio } from "../../domain/market-position-pick";
import type { ParticipationGroup, ParticipationTable, SegmentRound, SegmentTraits } from "../../domain/segment-position-pick";
import type { AuctionReadDatabase } from "./drizzle-auction-reader";
import { ownMarketRevisions } from "./drizzle-market-round-reader";
import { bidRateValue } from "./postgres-row-values";

export type TraitColumns = Readonly<{
  base_amount: string | null;
  organization_key: string;
  eligibility_area_key: string;
  location_key: string;
}>;

/**
 * revision 하나의 무리 표지 열이다. 구매기관은 가장 작은 번호 하나(실험실이 `;`로 이은 첫 기관), 참가제한지역과 공고지역은 코드 값
 * 번호를 정렬해 이은 묶음이다. 값이 없으면 빈 묶음 표지 하나로 모인다.
 */
export function traitColumns(revisionId: SQL): SQL {
  const codes = (role: string) => sql`coalesce((
      select array_agg(link.code_value_id order by link.code_value_id)::text
        from core.auction_revision_code_value link
       where link.auction_revision_id = ${revisionId} and link.role = ${role}), '')`;
  return sql`
    coalesce((select min(purchaser.organization_id)::text
                from core.auction_organization purchaser
               where purchaser.auction_revision_id = ${revisionId} and purchaser.role = 'purchaser'), '') as organization_key,
    ${codes("eligibility_area")} as eligibility_area_key,
    ${codes("location_sido")} || '|' || ${codes("location_sigungu")} as location_key`;
}

/** 금액 열은 core에서 KRW 소수 둘째 자리 numeric이다. 부동소수로 바꾸지 않고 domain factory가 scale을 확인한다. */
function moneyOf(amount: string | null): Money | null {
  return amount === null ? null : krw(canonicalDecimal(amount, 2));
}

export function traitsOf(row: TraitColumns): SegmentTraits {
  return {
    baseAmount: moneyOf(row.base_amount),
    participation: { organization: row.organization_key, eligibilityArea: row.eligibility_area_key, location: row.location_key },
  };
}

function rowsOf<Row>(result: unknown): Row[] {
  return Array.isArray(result) ? result as Row[] : [];
}

/** B0 `marketRoundQuery`와 같은 공고·같은 경쟁 배치에 특징 열을 붙이고 (개찰 KST 달, 공고 번호) 순으로 낸다. */
export function segmentFirmRoundQuery(query: SegmentWindowQuery & { readonly supplierPartyId: bigint }): SQL {
  const parties = bigintArrayLiteral([query.supplierPartyId]);
  return sql`
    with ${ownMarketRevisions({ ...query, supplierPartyIds: [query.supplierPartyId] })}
    select latest.auction_attempt_id,
           round(latest.base_amount, 2)::text as base_amount,
           ${traitColumns(sql`latest.auction_revision_id`)},
           array_agg(round((bid.bid_rate / latest.floor_rate) * (latest.planned_amount / latest.base_amount),
                           ${FLOOR_RELATIVE_RATIO_SCALE}::int)::text
                     order by bid.bid_rate, bid.roster_ordinal)
             filter (where not (bid.supplier_party_id = any(${parties}::bigint[]))
                       and bid.bid_rate > 0 and bid.bid_rate < 200) as competitor_ratios
      from latest
      join core.bid_submission bid on bid.auction_revision_id = latest.auction_revision_id
     where latest.planned_amount / latest.base_amount between 0.969 and 1.031
     group by latest.auction_attempt_id, latest.auction_revision_id, latest.base_amount, latest.opened_at
    having bool_or(bid.supplier_party_id = any(${parties}::bigint[]))
     order by date_trunc('month', latest.opened_at at time zone 'Asia/Seoul'), latest.auction_attempt_id
  `;
}

/**
 * 창 안 그 하한율 전국 공고(마지막 revision, 예정÷기초 0.969~1.031)마다 투찰 수(투찰률 0~200)를 세고 무리별로 더한다. 투찰 0건
 * 공고도 공고 수에 든다. `grouping`으로 어느 무리 줄인지 가른다(1 = 그 열로 묶지 않음).
 */
// @plan-waiver index-without-leading-column core.auction_revision owner=#984 reason="V6 예상 참여 수는 창 안 모든 하한 90 최신 개정본의 참여 수를 무리별로 모아야 한다(운영 2.5초, 화면 경로 아님)" moveTrigger="성적 매기기(M3)가 업체마다 부르거나 운영 평균 3초 초과면 달마다 한 번 mart로 옮김(docs/operations/read-plan-check.md)"
export function segmentParticipationQuery(query: SegmentWindowQuery): SQL {
  const from = query.openedFrom.toString();
  const before = query.openedBefore.toString();
  return sql`
    with latest as (
      select distinct on (revision.auction_attempt_id)
             revision.auction_attempt_id, revision.auction_revision_id, revision.base_amount, revision.planned_amount
        from core.auction_revision revision
       where revision.opened_at >= ${from}::timestamptz
         and revision.opened_at < ${before}::timestamptz
         and revision.planned_amount is not null
         and revision.base_amount > 0
         and revision.floor_rate = ${query.floorRate}::numeric
       order by revision.auction_attempt_id, ${latestRevisionOrder("revision")}
    ), rounds as (
      select (select count(*) from core.bid_submission bid
               where bid.auction_revision_id = latest.auction_revision_id
                 and bid.bid_rate > 0 and bid.bid_rate < 200) as bids,
             ${traitColumns(sql`latest.auction_revision_id`)}
        from latest
       where latest.planned_amount / latest.base_amount between 0.969 and 1.031
    )
    select grouping(organization_key) as no_organization,
           grouping(eligibility_area_key) as no_eligibility_area,
           grouping(location_key) as no_location,
           organization_key, eligibility_area_key, location_key,
           count(*)::int as rounds, sum(bids)::bigint::text as bids
      from rounds
     group by grouping sets ((organization_key), (eligibility_area_key), (location_key), ())
  `;
}

export function segmentTargetQuery(auctionAttemptIds: readonly bigint[]): SQL {
  return sql`
    with latest as (
      select distinct on (revision.auction_attempt_id)
             revision.auction_attempt_id, revision.auction_revision_id, revision.base_amount, revision.floor_rate
        from core.auction_revision revision
       where revision.auction_attempt_id = any(${bigintArrayLiteral(auctionAttemptIds)}::bigint[])
       order by revision.auction_attempt_id, ${latestRevisionOrder("revision")}
    )
    select latest.auction_attempt_id::text as auction_attempt_id,
           round(latest.floor_rate, 3)::text as floor_rate,
           case when latest.base_amount > 0 then round(latest.base_amount, 2)::text end as base_amount,
           ${traitColumns(sql`latest.auction_revision_id`)}
      from latest
     order by latest.auction_attempt_id
  `;
}

type ParticipationRow = Readonly<{
  no_organization: number;
  no_eligibility_area: number;
  no_location: number;
  organization_key: string | null;
  eligibility_area_key: string | null;
  location_key: string | null;
  rounds: number;
  bids: string;
}>;

export class DrizzleSegmentMarketReader implements SegmentMarketReader {
  async findFirmRounds(
    snapshot: TransactionHandle,
    query: SegmentWindowQuery & { readonly supplierPartyId: bigint },
  ): Promise<readonly SegmentRound[]> {
    const database = transactionDatabase(snapshot) as AuctionReadDatabase;
    const rows = rowsOf<TraitColumns & { competitor_ratios: readonly string[] | null }>(
      await database.execute(segmentFirmRoundQuery(query)));
    return rows.map((row) => ({
      competitorRatios: (row.competitor_ratios ?? []).map((ratio) =>
        floorRelativeRatio(canonicalDecimal(ratio, FLOOR_RELATIVE_RATIO_SCALE))),
      traits: traitsOf(row),
    }));
  }

  async findParticipation(snapshot: TransactionHandle, query: SegmentWindowQuery): Promise<ParticipationTable> {
    const database = transactionDatabase(snapshot) as AuctionReadDatabase;
    const rows = rowsOf<ParticipationRow>(await database.execute(segmentParticipationQuery(query)));
    const organization = new Map<string, ParticipationGroup>();
    const eligibilityArea = new Map<string, ParticipationGroup>();
    const location = new Map<string, ParticipationGroup>();
    let overall: ParticipationGroup = { rounds: 0, bids: 0 };
    for (const row of rows) {
      // 투찰 수 합은 창 하나(석 달, 전국 수십만 건)라 Number로 정확하다.
      const group = { rounds: Number(row.rounds), bids: Number(row.bids) };
      const by = Number(row.no_organization) * 4 + Number(row.no_eligibility_area) * 2 + Number(row.no_location);
      if (by === 3) organization.set(row.organization_key!, group);
      else if (by === 5) eligibilityArea.set(row.eligibility_area_key!, group);
      else if (by === 6) location.set(row.location_key!, group);
      else if (by === 7) overall = group;
    }
    return { organization, eligibilityArea, location, overall };
  }

  async findTargets(snapshot: TransactionHandle, auctionAttemptIds: readonly bigint[]): Promise<readonly SegmentTarget[]> {
    if (auctionAttemptIds.length === 0) return [];
    const database = transactionDatabase(snapshot) as AuctionReadDatabase;
    const rows = rowsOf<TraitColumns & { auction_attempt_id: string; floor_rate: string | null }>(
      await database.execute(segmentTargetQuery(auctionAttemptIds)));
    return rows.map((row) => {
      const traits = traitsOf(row);
      return { auctionAttemptId: BigInt(row.auction_attempt_id), floorRate: bidRateValue(row.floor_rate), baseAmount: traits.baseAmount, traits };
    });
  }
}
