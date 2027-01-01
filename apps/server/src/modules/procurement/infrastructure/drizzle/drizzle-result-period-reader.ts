/**
 * @module 책임: 결과 기간 집계 port를 업체들의 명단 투찰에서 출발하는 회차 요약 집합 SQL 하나와 행 매핑으로 구현한다(#1174).
 *
 * 회차 선택은 결과 장부(`rosterFactsQuery`)와 같다: 업체 투찰이 그 회차 요약 revision 명단에 있고, 격리되지 않았고, 개찰 시각이 창 안이며,
 * 명단을 요약 개찰 시각 등호로 붙인다. 하한 위 최저·업체 수는 같은 식(`validBidColumns`)으로 센다. 다른 점은 셋이다.
 * - 기관 이름·공고 제목·명단 줄 수를 읽지 않는다 — 결과 말을 정하는 데 쓰지 않는 화면 칸이다. 낙찰 업체 후보는 순위가 물을 때만 읽는다
 *   (`withWinner`).
 * - 업체 몫(줄 수·최저·하한 위 최저)은 출발점인 업체 투찰 줄에서 바로 센다. 장부는 회차 명단을 다시 훑지만 같은 줄이다(같은 revision·같은
 *   개찰 시각·같은 업체).
 * - eaT 낙찰 결정이 관측된 회차는 명단 전체를 훑지 않는다. 판정이 결정을 먼저 쓰므로(`roundOutcomeOf` 1단계) 하한 위 최저·업체 수를 읽지
 *   않아도 결과가 같다. 2017년부터 100여 달을 셀 때 명단 훑기가 읽는 행의 대부분이라 이것을 줄여야 첫 접속 예산 안에 든다.
 */
import { sql, type SQL } from "drizzle-orm";

import type { LedgerResultFactRecord, ResultPeriodReader } from "../../application/result-period-reader";
import { roundSummaryOf, type RoundSummaryRelation } from "../../../../platform/database/round-summary/round-summary-relation";
import { bigintArrayLiteral } from "../../../../platform/database/sql-values";
import type { TransactionHandle } from "../../../../platform/database/unit-of-work";
import { LongComputation } from "../../../../platform/event-loop/long-computation";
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
import { attemptFilter } from "./drizzle-my-auction-ledger-reader";
import { bidRateValue, bigintValue, moneyValue, observedBidRateValue } from "./postgres-row-values";

type PostgresTimestamp = Parameters<typeof postgresInstant>[0];

type ResultFactRow = Readonly<{
  auction_attempt_id: string | bigint;
  supplier_party_id: string | bigint;
  opened_at: PostgresTimestamp;
  base_amount: string;
  planned_amount: string | null;
  currency: string;
  floor_rate: string | null;
  roster_observed: boolean;
  lowest_valid_rate: string | null;
  lowest_valid_amount: string | null;
  valid_supplier_count: number | string;
  solo_bid_code: string | null;
  award_supplier_party_id: string | bigint | null;
  award_rate: string | null;
  award_amount: string | null;
  own_bid_count: number | string;
  own_lowest_rate: string | null;
  own_lowest_amount: string | null;
  own_lowest_valid_rate: string | null;
  winner_party_id: string | bigint | null;
}>;

/** 낙찰 결정이 판정에 쓰일 만큼 관측됐는가다. 행 매핑(`awardDecisionOf`)이 결정으로 읽는 조건과 같아야 한다 — 업체와 낙찰률이 둘 다 있어야 한다. */
const decided = (award: SQL) => sql`(${award}.supplier_party_id is not null and ${award}.awarded_rate is not null)`;

/**
 * 낙찰 업체 후보다 — 장부의 `winnerLateral`과 같은 규칙이다: 관측된 결정의 업체가 먼저이고, 없으면 하한 위 최저를 낸 업체가 하나일 때만이다.
 * 결정 업체가 있는 회차는 lateral 조건이 바깥 줄만 보고 거짓이 되어 명단을 다시 찾지 않는다. 하한 위 최저(`roster.lowest_valid_rate`)는
 * 결정이 판정에 쓰일 만큼 관측되지 않은 회차에서만 셌으므로(위 `roster`) 결정 업체가 없는 회차에는 늘 있다.
 */
function winnerColumns(withWinner: boolean): { readonly join: SQL; readonly column: SQL } {
  if (!withWinner) return { join: sql``, column: sql`null::bigint as winner_party_id` };
  return {
    join: sql`
      left join lateral (
        select case when min(lowest.supplier_party_id) = max(lowest.supplier_party_id) then min(lowest.supplier_party_id) end as supplier_party_id
          from core.bid_submission lowest
         where award.supplier_party_id is null
           and lowest.auction_revision_id = own.auction_revision_id
           and lowest.opened_at = own.opened_at
           and ${usableRate(sql`lowest`)}
           and lowest.bid_rate = roster.lowest_valid_rate
      ) lowest_winner on true`,
    column: sql`coalesce(award.supplier_party_id, lowest_winner.supplier_party_id) as winner_party_id`,
  };
}

type ResultFactsInput = Parameters<ResultPeriodReader["findRosterResultFacts"]>[1];

export function resultFactsQuery(rounds: RoundSummaryRelation, input: ResultFactsInput): SQL {
  const parties = sql`${bigintArrayLiteral(input.supplierPartyIds)}::bigint[]`;
  const winner = winnerColumns(input.withWinner === true);
  return sql`
    with mine as materialized (
      select own_bid.auction_attempt_id, own_bid.auction_revision_id, own_bid.opened_at, own_bid.supplier_party_id, own_bid.bid_rate,
             own_bid.effective_amount
        from core.bid_submission own_bid
       where own_bid.supplier_party_id = any(${parties})
         and ${windowPredicate(sql`own_bid.opened_at`, input)}
         ${attemptFilter(sql`own_bid.auction_attempt_id`, input.auctionAttemptIds)}
    ), own as materialized (
      -- 업체 몫을 먼저 묶는다. 장부 명단 집계와 같은 줄이다: 요약 revision, 요약 개찰 시각 등호, 같은 업체. 회차 칸을 먼저 만들고 이 묶음을
      -- 붙이면 planner가 회차 수를 1로 잘못 세어 회차마다 업체 줄 전부를 다시 묶는다(운영 9년 창에서 90초를 넘었다).
      select summary.auction_attempt_id, summary.auction_revision_id, summary.opened_at, mine.supplier_party_id,
             count(*)::integer as bid_count,
             min(mine.bid_rate) filter (where ${usableRate(sql`mine`)}) as lowest_rate,
             ${lowestBidAmount(sql`mine`, usableRate(sql`mine`))} as lowest_amount,
             min(mine.bid_rate) filter (where ${usableRate(sql`mine`)} and mine.bid_rate >= summary.floor_rate) as lowest_valid_rate,
             -- 회차마다 하나라 묶음 안에서 모두 같다.
             max(awarded_bid.effective_amount) as award_amount
        from (select distinct auction_attempt_id, auction_revision_id, opened_at from mine) candidate
        -- 업체 줄이 아니라 서로 다른 회차마다 찾는다. 그래야 추정 비용이 JIT 최적화 문턱(운영 50만) 아래에 머문다 — 넘으면 컴파일에만 0.9초가
        -- 든다(운영 측정 2026-12-20).
        cross join ${rounds.at(sql`candidate.auction_attempt_id`, (round) => sql`
          ${round}.auction_revision_id = candidate.auction_revision_id
          and ${round}.opened_at = candidate.opened_at
          -- 격리된 회차는 화면이 읽지 않는다(EAT-199). 개찰 시각이 없는 회차는 위 등호에서 이미 빠졌다.
          and ${round}.quarantine_reason is null
          and ${windowPredicate(sql`${round}.opened_at`, input)}`)} summary
        ${awardedBidLateral(sql`candidate`)}
        join mine on mine.auction_revision_id = summary.auction_revision_id and mine.opened_at = summary.opened_at
       group by summary.auction_attempt_id, summary.auction_revision_id, summary.opened_at, mine.supplier_party_id
    )
    select own.auction_attempt_id, own.supplier_party_id, own.opened_at,
           summary.base_amount::text as base_amount,
           -- 예정가격 0은 eaT가 추첨 전·유찰 회차에 보내는 값이라 금액이 아니다(domain-and-data). 모름으로 읽는다.
           nullif(summary.planned_amount, 0)::text as planned_amount, summary.currency,
           summary.floor_rate::text as floor_rate,
           -- 명단 블록을 관측하지 못한 revision은 줄 수가 null이다. 0곳과 모름을 가른다.
           revision.roster_submission_count is not null as roster_observed,
           roster.lowest_valid_rate::text as lowest_valid_rate, roster.lowest_valid_amount::text as lowest_valid_amount, roster.valid_supplier_count, solo_bid.code as solo_bid_code,
           award.supplier_party_id as award_supplier_party_id, award.awarded_rate::text as award_rate,
           own.award_amount::text as award_amount,
           own.bid_count as own_bid_count, own.lowest_rate::text as own_lowest_rate, own.lowest_amount::text as own_lowest_amount,
           own.lowest_valid_rate::text as own_lowest_valid_rate,
           ${winner.column}
      from own
      cross join ${rounds.at(sql`own.auction_attempt_id`)} summary
      join core.auction_revision revision on revision.auction_revision_id = own.auction_revision_id
      -- eaT가 이 명단 revision에 낸 낙찰 결정이다(revision마다 하나, unique).
      left join core.award_decision award on award.auction_revision_id = own.auction_revision_id
      left join lateral (
        select ${validBidColumns(sql`bid`, sql`summary.floor_rate`)}
          from core.bid_submission bid
         -- 결정이 관측된 회차는 이 조건이 바깥 줄만 보고 거짓이 되어 명단을 훑지 않는다.
         where not ${decided(sql`award`)}
           and bid.auction_revision_id = own.auction_revision_id
           and bid.opened_at = own.opened_at
      ) roster on true
      ${winner.join}
      ${latestSoloBidLateral()}
  `;
}

function factOf(row: ResultFactRow, withWinner: boolean): LedgerResultFactRecord {
  const openedAt = postgresInstant(row.opened_at);
  if (openedAt === null) throw new TypeError("결과 기간 집계의 opened_at이 비어 있다");
  return {
    auctionAttemptId: bigintValue(row.auction_attempt_id),
    supplierPartyId: bigintValue(row.supplier_party_id),
    openedAt,
    baseAmount: moneyValue(row.base_amount, row.currency, true),
    plannedAmount: moneyValue(row.planned_amount, row.currency, false),
    floorRate: bidRateValue(row.floor_rate),
    rosterObserved: row.roster_observed,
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
    ...(withWinner ? { winnerPartyId: row.winner_party_id === null ? null : bigintValue(row.winner_party_id) } : {}),
  };
}

export class DrizzleResultPeriodReader implements ResultPeriodReader {
  async findRosterResultFacts(snapshot: TransactionHandle, input: ResultFactsInput, work: LongComputation = new LongComputation()): Promise<readonly LedgerResultFactRecord[]> {
    const rounds = await roundSummaryOf(snapshot);
    if (rounds === null || input.supplierPartyIds.length === 0) return [];
    const withWinner = input.withWinner === true;
    return work.map(await rowsOf<ResultFactRow>(snapshot, resultFactsQuery(rounds, input)), (row) => factOf(row, withWinner));
  }
}
