/**
 * @module 책임: 홈 집계 줄 사실 port를 업체들의 명단 투찰에서 출발하는 회차 요약 집합 SQL 하나와 행 매핑으로 구현한다(#1178). `내 지역`을
 * 고르는 SQL은 `home-region-sql.ts`가, 공고의 마감 시각을 읽는 SQL은 `home-closing-sql.ts`가 소유한다.
 *
 * 회차 선택과 결과 판정 재료는 결과 기간 집계 SQL(`drizzle-result-period-reader.ts`의 `resultFactsQuery`)과 같은 꼴이다: 업체 투찰이 그 회차
 * 요약 revision 명단에 있고, 격리되지 않았고, 개찰 시각이 창 안이며, 명단을 요약 개찰 시각 등호로 붙이고, eaT 낙찰 결정이 관측된 회차는 명단을
 * 훑지 않는다. 더한 칸은 홈 줄이 보이는 것뿐이다 — 기관·제목, 명단 줄 수, 이 업체의 개찰 순위, 결과가 처음 실린 시각. 두 SQL의 회차 선택을
 * 바꿀 때는 함께 바꾼다. 같은 달이면 결과 기간 집계와 같은 줄이어야 홈 머리와 결과 화면이 같은 숫자를 낸다.
 */
import { sql, type SQL } from "drizzle-orm";

import type { AuctionLedgerWindow } from "../../application/auction-ledger-reader";
import type { MyHomeReader, MyHomeRosterFactRecord } from "../../application/my-home-reader";
import type { MyHomeSidoTally } from "../../home/application/home-region";
import { homeClosingsQuery } from "../../home/infrastructure/drizzle/home-closing-sql";
import { homeTopSidoQuery } from "../../home/infrastructure/drizzle/home-region-sql";
import { roundSummaryOf, type RoundSummaryRelation } from "../../../../platform/database/round-summary/round-summary-relation";
import { bigintArrayLiteral } from "../../../../platform/database/sql-values";
import type { TransactionHandle } from "../../../../platform/database/unit-of-work";
import { awardedBidLateral, lowestBidAmount } from "../../shared/roster-amount/infrastructure/drizzle/roster-amount-sql";
import {
  awardDecisionOf,
  latestSoloBidLateral,
  rowsOf,
  soloBidOf,
  usableRate,
  validBidColumns,
  windowPredicate,
} from "./drizzle-auction-ledger-reader";
import { postgresInstant } from "./drizzle-auction-reader";
import { organizationLabelSql, supplierPartyLabelSql } from "./organization-label-sql";
import { bidRateValue, bigintValue, moneyValue, observedBidRateValue, observedLabel } from "./postgres-row-values";

type PostgresTimestamp = Parameters<typeof postgresInstant>[0];

type HomeFactRow = Readonly<{
  auction_attempt_id: string | bigint;
  supplier_party_id: string | bigint;
  opened_at: PostgresTimestamp;
  organization_id: string | bigint;
  organization_label: string | null;
  title: string | null;
  item_label: string | null;
  base_amount: string;
  planned_amount: string | null;
  currency: string;
  floor_rate: string | null;
  roster_observed: boolean;
  roster_size: number | string | null;
  lowest_valid_rate: string | null;
  lowest_valid_amount: string | null;
  valid_supplier_count: number | string;
  solo_bid_code: string | null;
  award_supplier_party_id: string | bigint | null;
  award_rate: string | null;
  award_amount: string | null;
  award_supplier_label: string | null;
  own_bid_count: number | string;
  own_lowest_rate: string | null;
  own_lowest_amount: string | null;
  own_lowest_valid_rate: string | null;
  own_rank: number | string | null;
  result_visible_at: PostgresTimestamp;
}>;

type ClosingRow = Readonly<{ auction_attempt_id: string; deadline_at: PostgresTimestamp }>;

type TopSidoRow = Readonly<{ sido_id: string | bigint; auction_count: number; counted_auctions: number }>;

/** 낙찰 결정이 판정에 쓰일 만큼 관측됐는가다. 행 매핑(`awardDecisionOf`)이 결정으로 읽는 조건과 같아야 한다. */
const decided = (award: SQL) => sql`(${award}.supplier_party_id is not null and ${award}.awarded_rate is not null)`;

export function homeRosterFactsQuery(
  rounds: RoundSummaryRelation,
  input: AuctionLedgerWindow & { readonly supplierPartyIds: readonly bigint[] },
): SQL {
  const parties = sql`${bigintArrayLiteral(input.supplierPartyIds)}::bigint[]`;
  return sql`
    with mine as materialized (
      select own_bid.auction_attempt_id, own_bid.auction_revision_id, own_bid.opened_at, own_bid.supplier_party_id, own_bid.bid_rate,
             own_bid.effective_amount,
             own_bid.rank
        from core.bid_submission own_bid
       where own_bid.supplier_party_id = any(${parties})
         and ${windowPredicate(sql`own_bid.opened_at`, input)}
    ), own as materialized (
      -- 업체 몫을 회차 칸보다 먼저 묶는다. 결과 기간 집계 SQL과 같은 순서다 — 회차 칸을 먼저 만들면 planner가 회차 수를 1로 세어 회차마다
      -- 업체 줄 전부를 다시 묶는다.
      select summary.auction_attempt_id, summary.auction_revision_id, summary.opened_at, mine.supplier_party_id,
             count(*)::integer as bid_count,
             min(mine.bid_rate) filter (where ${usableRate(sql`mine`)}) as lowest_rate,
             ${lowestBidAmount(sql`mine`, usableRate(sql`mine`))} as lowest_amount,
             min(mine.bid_rate) filter (where ${usableRate(sql`mine`)} and mine.bid_rate >= summary.floor_rate) as lowest_valid_rate,
             -- 회차마다 하나라 묶음 안에서 모두 같다.
             max(awarded_bid.effective_amount) as award_amount,
             min(mine.rank) as own_rank
        from (select distinct auction_attempt_id, auction_revision_id, opened_at from mine) candidate
        cross join ${rounds.at(sql`candidate.auction_attempt_id`, (round) => sql`
          ${round}.auction_revision_id = candidate.auction_revision_id
          and ${round}.opened_at = candidate.opened_at
          and ${round}.quarantine_reason is null
          and ${windowPredicate(sql`${round}.opened_at`, input)}`)} summary
        ${awardedBidLateral(sql`candidate`)}
        join mine on mine.auction_revision_id = summary.auction_revision_id and mine.opened_at = summary.opened_at
       group by summary.auction_attempt_id, summary.auction_revision_id, summary.opened_at, mine.supplier_party_id
    )
    select own.auction_attempt_id, own.supplier_party_id, own.opened_at,
           summary.organization_id, ${organizationLabelSql(sql`summary.organization_id`)} as organization_label, revision.title, summary.item_label,
           summary.base_amount::text as base_amount,
           -- 예정가격 0은 eaT가 추첨 전·유찰 회차에 보내는 값이라 금액이 아니다(domain-and-data). 모름으로 읽는다.
           nullif(summary.planned_amount, 0)::text as planned_amount, summary.currency,
           summary.floor_rate::text as floor_rate,
           -- 명단 블록을 관측하지 못한 revision은 줄 수가 null이다. 0곳과 모름을 가른다.
           revision.roster_submission_count is not null as roster_observed, revision.roster_submission_count as roster_size,
           roster.lowest_valid_rate::text as lowest_valid_rate, roster.lowest_valid_amount::text as lowest_valid_amount, roster.valid_supplier_count, solo_bid.code as solo_bid_code,
           award.supplier_party_id as award_supplier_party_id, award.awarded_rate::text as award_rate,
           own.award_amount::text as award_amount,
           ${supplierPartyLabelSql(sql`award.supplier_party_id`)} as award_supplier_label,
           own.bid_count as own_bid_count, own.lowest_rate::text as own_lowest_rate, own.lowest_amount::text as own_lowest_amount,
           own.lowest_valid_rate::text as own_lowest_valid_rate,
           own.own_rank, summary.result_visible_at
      from own
      cross join ${rounds.at(sql`own.auction_attempt_id`)} summary
      join core.auction_revision revision on revision.auction_revision_id = own.auction_revision_id
      left join core.award_decision award on award.auction_revision_id = own.auction_revision_id
      left join lateral (
        select ${validBidColumns(sql`bid`, sql`summary.floor_rate`)}
          from core.bid_submission bid
         -- 결정이 관측된 회차는 이 조건이 바깥 줄만 보고 거짓이 되어 명단을 훑지 않는다.
         where not ${decided(sql`award`)}
           and bid.auction_revision_id = own.auction_revision_id
           and bid.opened_at = own.opened_at
      ) roster on true
      ${latestSoloBidLateral()}
  `;
}

function countOrNull(value: number | string | null): number | null {
  return value === null ? null : Number(value);
}

function factOf(row: HomeFactRow): MyHomeRosterFactRecord {
  const openedAt = postgresInstant(row.opened_at);
  if (openedAt === null) throw new TypeError("홈 줄 사실의 opened_at이 비어 있다");
  return {
    auctionAttemptId: bigintValue(row.auction_attempt_id),
    supplierPartyId: bigintValue(row.supplier_party_id),
    openedAt,
    organizationId: bigintValue(row.organization_id),
    // 장부 행 매핑과 같은 정규화다 — 원천 라벨·제목 끝의 공백을 지우고 빈 글은 모름으로 읽는다. 다르게 읽으면 같은 공고가 홈과 결과 화면에서
    // 다른 이름으로 보인다(운영 대조 2026-12-21: 857줄 중 32줄이 끝 공백만 달랐다).
    organizationLabel: observedLabel(row.organization_label),
    title: observedLabel(row.title),
    itemLabel: observedLabel(row.item_label),
    winner: row.award_supplier_party_id === null
      ? null
      : { supplierPartyId: bigintValue(row.award_supplier_party_id), label: observedLabel(row.award_supplier_label) },
    baseAmount: moneyValue(row.base_amount, row.currency, true),
    plannedAmount: moneyValue(row.planned_amount, row.currency, false),
    floorRate: bidRateValue(row.floor_rate),
    rosterObserved: row.roster_observed,
    rosterSize: countOrNull(row.roster_size),
    // 낙찰 결정이 관측된 회차는 명단을 훑지 않는다 — 집계가 빈 입력을 세어 null·0이다. 판정은 결정을 먼저 쓰므로 이 칸을 읽지 않는다.
    lowestValidRate: observedBidRateValue(row.lowest_valid_rate),
    lowestValidAmount: moneyValue(row.lowest_valid_amount, row.currency, false),
    validSupplierCount: Number(row.valid_supplier_count),
    soloBid: soloBidOf(row.solo_bid_code),
    awardDecision: awardDecisionOf(row),
    ownBidCount: Number(row.own_bid_count),
    ownLowestRate: observedBidRateValue(row.own_lowest_rate),
    ownLowestAmount: moneyValue(row.own_lowest_amount, row.currency, false),
    ownLowestValidRate: observedBidRateValue(row.own_lowest_valid_rate),
    ownRank: countOrNull(row.own_rank),
    resultVisibleAt: postgresInstant(row.result_visible_at),
  };
}

export class DrizzleMyHomeReader implements MyHomeReader {
  async findRosterFacts(
    snapshot: TransactionHandle,
    input: AuctionLedgerWindow & { readonly supplierPartyIds: readonly bigint[] },
  ): Promise<readonly MyHomeRosterFactRecord[]> {
    const rounds = await roundSummaryOf(snapshot);
    if (rounds === null || input.supplierPartyIds.length === 0) return [];
    return (await rowsOf<HomeFactRow>(snapshot, homeRosterFactsQuery(rounds, input))).map(factOf);
  }

  async findTopSido(
    snapshot: TransactionHandle,
    input: AuctionLedgerWindow & { readonly supplierPartyIds: readonly bigint[] },
  ): Promise<MyHomeSidoTally | null> {
    const rounds = await roundSummaryOf(snapshot);
    if (rounds === null || input.supplierPartyIds.length === 0) return null;
    const [top] = await rowsOf<TopSidoRow>(snapshot, homeTopSidoQuery(rounds, input));
    return top === undefined
      ? null
      : { sidoId: bigintValue(top.sido_id), auctionCount: top.auction_count, countedAuctions: top.counted_auctions };
  }

  async findClosings(snapshot: TransactionHandle, auctionAttemptIds: readonly bigint[]): ReturnType<MyHomeReader["findClosings"]> {
    if (auctionAttemptIds.length === 0) return new Map();
    const rows = await rowsOf<ClosingRow>(snapshot, homeClosingsQuery(auctionAttemptIds));
    return new Map(rows.flatMap((row) => {
      const closesAt = postgresInstant(row.deadline_at);
      return closesAt === null ? [] : [[bigintValue(row.auction_attempt_id), closesAt] as const];
    }));
  }
}
