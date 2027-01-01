/**
 * @module 책임: 학교의 지난 회차 port를 회차 요약(활성 build와 그 뒤에 수집한 공고, ADR 0140)의 기관 범위에서 출발하는 장부 회차 조각(`ledgerRoundsCte`) SQL
 * 하나와, 앞서 고른 회차의 명단 투찰률 SQL 하나로 구현한다(#1245, ADR 0141).
 *
 * 회차의 결과·하한·낙찰 업체는 장부와 같은 조각이 센다 — 같은 공고가 학교 화면과 결과 화면에서 다른 결과가 되지 않는다(ADR 0106 결정 5). 학교
 * 하나의 24달은 수십 회차라 회차마다 명단을 한 번 훑는 장부 조각을 그대로 쓴다.
 *
 * 회차의 품목은 build에만 있다. 입찰 중에 한 번이라도 build에 든 공고는 그때 적은 품목이 있고, build 뒤에 처음 본 공고는 다음 build까지 품목 모름이다.
 */
import { AUCTION_ITEM_ATOMS, CODE_SCHEME_NAMES, type AuctionItemAtom } from "@eatbid/contracts";
import { sql, type SQL } from "drizzle-orm";

import { roundSummaryRelation } from "../../../../../platform/database/round-summary/round-summary-relation";
import type { RoundSummarySource } from "../../../../../platform/database/round-summary/round-summary-basis";
import { readRoundSummarySource } from "../../../../../platform/database/round-summary/round-summary-source";
import { bigintArrayLiteral, textArrayLiteral } from "../../../../../platform/database/sql-values";
import { itemPredicate } from "../../../infrastructure/drizzle/analysis-time-series-query";
import type { AuctionReadDatabase, AuctionSnapshotDatabase } from "../../../infrastructure/drizzle/drizzle-auction-reader";
import {
  latestSoloBidLateral,
  ledgerRoundsCte,
  roundFactOf,
  usableRate,
  type FactRow,
} from "../../../infrastructure/drizzle/drizzle-auction-ledger-reader";
import { ORG_ROUND_SUMMARY, readActiveMartBuildLineage } from "../../../infrastructure/drizzle/drizzle-mart-build-reader";
import { bigintValue, moneyValue, observedBidRateValue } from "../../../infrastructure/drizzle/postgres-row-values";
import type {
  OrganizationRoundBidRecord,
  OrganizationRoundReader,
  OrganizationRoundRead,
  OrganizationRoundsQuery,
  OrganizationRoundsRead,
} from "../../application/organization-round-reader";

type RoundRow = Omit<FactRow, "supplier_party_id"> & Readonly<{
  auction_revision_id: string | bigint | null;
  opened_at_text: string | null;
  items: readonly string[] | null;
  /** 회차를 고르는 차례다(1부터). 앞의 `limit`건이 줄로 오고 그 앞의 `pointsLimit`건이 점을 싣는다. */
  pick_order: number;
  sample_count: number;
  item_counts: readonly { item: string; count: number }[] | null;
  item_unobserved: number;
}>;

type BidRow = Readonly<{ auction_revision_id: string | bigint; opened_at_text: string; supplier_party_id: string | bigint; bid_rate: string; effective_amount: string | null; currency: string }>;

/** 활성 build가 없으면 `source`가 null이고 줄이 없다. */
export function organizationRoundsQuery(query: OrganizationRoundsQuery, source: RoundSummarySource | null): SQL {
  const itemBuildId = sql`${source?.buildId ?? null}::bigint`;
  const nearest = query.around === null ? sql`` : sql`abs(extract(epoch from picked.opened_at - ${query.around.toString()}::timestamptz)),`;
  const floor = query.floorRate === null ? sql`` : sql`and by_organization.floor_rate = ${query.floorRate}::numeric`;
  return sql`
    with item_atom as (
      select value.code_value_id, value.code
        from core.code_value value
        join core.code_scheme scheme on scheme.code_scheme_id = value.code_scheme_id
       where scheme.namespace = ${CODE_SCHEME_NAMES.auctionItem}
    ),
    ${ledgerRoundsCte(
      sql`(
        select * from ${roundSummaryRelation(source).rows} by_organization
         where by_organization.organization_id = ${query.organizationId}::bigint
           ${floor}
      ) summary`,
      query,
      latestSoloBidLateral(),
      true,
    )},
    -- 회차의 품목 원자다. 원자가 없으면 빈 배열이고 그것이 "품목 모름"이다(분석의 품목 미확인과 같은 정의).
    round_items as (
      select rounds.auction_attempt_id,
             coalesce(array_agg(item_atom.code) filter (where item_atom.code is not null), '{}'::text[]) as items
        from rounds
        left join mart.org_round_summary_item bridge
          on bridge.build_id = ${itemBuildId}
         and bridge.auction_attempt_id = rounds.auction_attempt_id
        left join item_atom on item_atom.code_value_id = bridge.item_code_value_id
       group by rounds.auction_attempt_id
    ),
    -- 품목 거름은 분석 조건·자주 넣는 업체와 같은 술어(itemPredicate, 회차 요약 다리표)다. 품목 모름의 정의가 한 곳에만 있다.
    picked as (
      select rounds.*, round_items.items
        from rounds
        join round_items on round_items.auction_attempt_id = rounds.auction_attempt_id
        cross join lateral (select ${itemBuildId} as build_id, rounds.auction_attempt_id) summary
       where true ${itemPredicate(query.itemFilter) ?? sql``}
    ),
    totals as (
      select (select count(*) from picked)::int as sample_count,
             (select json_agg(json_build_object('item', counted.item, 'count', counted.count))
                from (select unnest(round_items.items) as item, count(*)::int as count from round_items group by 1) counted) as item_counts,
             (select count(*) from round_items where cardinality(round_items.items) = 0)::int as item_unobserved
    )
    select page.*, totals.sample_count, totals.item_counts, totals.item_unobserved
      from totals
      left join lateral (
        select picked.auction_attempt_id, picked.auction_revision_id, picked.opened_at, picked.opened_at::text as opened_at_text,
               picked.organization_id, picked.organization_label, picked.display_bid_no, picked.title,
               picked.base_amount::text as base_amount, nullif(picked.planned_amount, 0)::text as planned_amount, picked.currency,
               picked.floor_rate::text as floor_rate, picked.roster_observed, picked.bidder_count,
               picked.lowest_valid_rate::text as lowest_valid_rate, picked.lowest_valid_amount::text as lowest_valid_amount,
               0 as own_bid_count, null::text as own_lowest_rate, null::text as own_lowest_amount, null::text as own_lowest_valid_rate,
               picked.valid_supplier_count, picked.solo_bid_code,
               picked.award_supplier_party_id, picked.award_rate::text as award_rate, picked.award_amount::text as award_amount,
               picked.winner_party_id, picked.winner_label, picked.items,
               row_number() over (order by ${nearest} picked.opened_at desc, picked.auction_attempt_id desc)::int as pick_order
          from picked
         order by pick_order
         limit ${query.limit}
      ) page on true
     order by page.opened_at desc nulls last, page.auction_attempt_id desc`;
}

/**
 * 앞서 고른(`pick_order`) 회차들의 명단 투찰률과 금액이다. 명단은 (개정본, 개찰 시각) 등호로 붙인다 — 장부 조각과 같은 연결이고, 개찰 시각 등호가 연도 파티션을 하나로
 * 줄인다. 투찰률이 원천 자리표시자(0·200 넘음)인 줄은 점이 아니라 뺀다(장부의 `usableRate`).
 */
export function organizationRoundBidsQuery(rounds: readonly { readonly revisionId: bigint; readonly openedAt: string }[]): SQL {
  return sql`
    select bid.auction_revision_id, bid.opened_at::text as opened_at_text, bid.supplier_party_id, bid.bid_rate::text as bid_rate,
           bid.effective_amount::text as effective_amount, bid.currency
      from unnest(${bigintArrayLiteral(rounds.map((round) => round.revisionId))}::bigint[],
                  ${textArrayLiteral(rounds.map((round) => round.openedAt))}::timestamptz[]) as picked(revision_id, opened_at)
      join core.bid_submission bid
        on bid.auction_revision_id = picked.revision_id
       and bid.opened_at = picked.opened_at
     where ${usableRate(sql`bid`)}
     order by bid.auction_revision_id, bid.roster_ordinal`;
}

const ATOMS = new Set<string>(AUCTION_ITEM_ATOMS);
const isAtom = (value: string): value is AuctionItemAtom => ATOMS.has(value);
const atomOrder = (atom: AuctionItemAtom) => AUCTION_ITEM_ATOMS.indexOf(atom);

function rowsOf<Row>(result: unknown): Row[] {
  return Array.isArray(result) ? result as Row[] : [];
}

async function roundsIn(snapshot: AuctionReadDatabase, query: OrganizationRoundsQuery): Promise<OrganizationRoundsRead | null> {
  const exists = rowsOf<{ found: boolean }>(await snapshot.execute(sql`
    select exists(select 1 from core.organization where organization_id = ${query.organizationId}::bigint) as found`));
  if (exists[0]?.found !== true) return null;
  const lineage = await readActiveMartBuildLineage(snapshot, ORG_ROUND_SUMMARY);
  const source = await readRoundSummarySource(snapshot);
  const rows = rowsOf<RoundRow>(await snapshot.execute(organizationRoundsQuery(query, source)));
  const totals = rows[0];
  const pageRows = rows.filter((row) => row.auction_attempt_id !== null);
  const pointRounds = pageRows.filter((row) => row.pick_order <= query.pointsLimit).flatMap((row) =>
    row.auction_revision_id === null || row.opened_at_text === null ? [] : [{ revisionId: bigintValue(row.auction_revision_id), openedAt: row.opened_at_text }]);
  const bids = pointRounds.length === 0 ? new Map<string, OrganizationRoundBidRecord[]>() : await bidsOf(snapshot, pointRounds);
  const rounds = pageRows.map((row): OrganizationRoundRead => {
    const read = {
      fact: roundFactOf(row, true),
      items: (row.items ?? []).filter(isAtom).sort((left, right) => atomOrder(left) - atomOrder(right)),
    };
    if (row.pick_order > query.pointsLimit || row.auction_revision_id === null) return read;
    return { ...read, bids: bids.get(`${bigintValue(row.auction_revision_id)}@${row.opened_at_text}`) ?? [] };
  });
  const itemCounts = new Map<AuctionItemAtom, number>(AUCTION_ITEM_ATOMS.map((atom) => [atom, 0]));
  for (const entry of totals?.item_counts ?? []) if (isAtom(entry.item)) itemCounts.set(entry.item, entry.count);
  return {
    rounds,
    sampleCount: totals?.sample_count ?? 0,
    itemCounts,
    itemUnobserved: totals?.item_unobserved ?? 0,
    lineage,
    basis: source,
  };
}

async function bidsOf(snapshot: AuctionReadDatabase, rounds: readonly { readonly revisionId: bigint; readonly openedAt: string }[]): Promise<Map<string, OrganizationRoundBidRecord[]>> {
  const byRound = new Map<string, OrganizationRoundBidRecord[]>();
  for (const row of rowsOf<BidRow>(await snapshot.execute(organizationRoundBidsQuery(rounds)))) {
    const rate = observedBidRateValue(row.bid_rate);
    if (rate === null) continue;
    const key = `${bigintValue(row.auction_revision_id)}@${row.opened_at_text}`;
    byRound.set(key, [...byRound.get(key) ?? [], {
      supplierPartyId: bigintValue(row.supplier_party_id), bidRate: rate, amount: moneyValue(row.effective_amount, row.currency, false),
    }]);
  }
  return byRound;
}

export class DrizzleOrganizationRoundReader implements OrganizationRoundReader {
  constructor(private readonly database: AuctionSnapshotDatabase) {}

  /** 계보, 회차, 점을 한 스냅샷에서 읽는다. 문장 사이에 build가 바뀌면 적힌 계보와 회차가 다른 build에서 나온다. */
  async readRounds(query: OrganizationRoundsQuery): Promise<OrganizationRoundsRead | null> {
    return this.database.transaction((snapshot) => roundsIn(snapshot, query), { isolationLevel: "repeatable read", accessMode: "read only" });
  }
}
