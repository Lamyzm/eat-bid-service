/**
 * @module 책임: `내 지역 다른 공고` port를 회차 요약의 개찰 기간에서 출발하는 집합 SQL(계정 투찰·관측 anti-join, 장부 회차 사실), 한 쪽
 * 회차의 낙찰 업체·참여 수 SQL과 코드 사용 여부 SQL로 구현한다.
 *
 * 지역 회차는 30일에 수천 건이다. 낙찰 판정에 드는 칸만 전부 읽고, 낙찰 업체·참여 수처럼 명단을 다시 훑는 칸은 보이는 쪽의 회차만 읽는다 —
 * 전부 읽으면 2,518회차에서 0.3초가 더 든다(2026-12-19 운영 측정, #1151).
 */
import { sql, type SQL } from "drizzle-orm";

import type { CodeReferenceRecord } from "../../application/auction-reader";
import type { AreaAwardRoundQuery, AreaAwardRoundRecord, AreaAwardsReader, AreaRoundWinnerRecord, AreaUseRecord } from "../../application/area-awards-reader";
import { roundSummaryOf, type RoundSummaryRelation } from "../../../../platform/database/round-summary/round-summary-relation";
import { bigintArrayLiteral } from "../../../../platform/database/sql-values";
import type { TransactionHandle } from "../../../../platform/database/unit-of-work";
import type { Temporal } from "@eatbid/domain";
import { latestSoloBidLateral, ledgerRoundsCte, roundFactOf, rowsOf, windowPredicate, type FactRow } from "./drizzle-auction-ledger-reader";
import { ELIGIBILITY_AREA_ROLE, eligibilityAreaCodeCte } from "./eligibility-area-sql";
import { bigintValue, observedLabel } from "./postgres-row-values";

const ids = (values: readonly bigint[]): SQL => sql`${bigintArrayLiteral(values)}::bigint[]`;

/**
 * 사용 여부를 가릴 때 코드마다 보는 최근 revision 수다. 색인(`code_value_id, auction_revision_id`)을 뒤에서 읽어 가장 늦게 들어온 revision부터
 * 본다 — 앞에서 훑으면 서울/전체처럼 44만 revision인 코드를 다 읽는다. 재처리·백필은 옛 공고를 새 id로 넣을 수 있어 하나만 보면 쓰이는
 * 코드를 옛 코드로 잘못 읽는다. 그래서 여럿을 보고 그중 가장 늦은 공고 시각을 쓴다. 쓰이는 코드는 매일 새 공고가 들어와 이 수 안에 든다.
 */
const AREA_USE_RECENT_REVISIONS = 200;

export function areaAwardRoundsQuery(rounds: RoundSummaryRelation, query: AreaAwardRoundQuery): SQL {
  return sql`
    with area_rounds as materialized (
      select summary.auction_attempt_id, summary.auction_revision_id
        -- 공고마다 한 줄씩 찾는 at()을 쓰지 않는다. 지역 코드에서 출발하면 큰 지역은 지난 개정본 수십만 건을 다 거친다. 개찰 기간이 상수라 회차 요약에서 출발한다.
        from ${rounds.rows} summary
       where summary.quarantine_reason is null
         and summary.opened_at is not null
         and ${windowPredicate(sql`summary.opened_at`, query)}
         -- 기간 안의 회차마다 고른 지역이 있는지 한 줄만 찾는다. 그냥 join하거나 exists로 쓰면 planner가 지역 코드의 지난 개정본 전부를 hash로 읽는 길을
         -- 고를 수 있다(전국을 고른 합성 자료, #1344). 값 하나로 쓰는 부분질의는 그렇게 풀리지 않는다. 고른 지역이 둘 이상 걸린 회차가 있어 limit이 있어야 한다.
         -- 찾은 코드를 고른 지역과 다시 견주는 것은 답을 바꾸지 않는다. planner가 남는 회차를 고른 지역 수에 비례해 셈하게 하려는 것이고, is not null로
         -- 쓰면 기간 안의 회차가 모두 남는다고 셈한다.
         and (
           select link.code_value_id from core.auction_revision_code_value link
            where link.auction_revision_id = summary.auction_revision_id
              and link.role = ${ELIGIBILITY_AREA_ROLE}
              and link.code_value_id = any(${ids(query.areaIds)})
            limit 1
         ) = any(${ids(query.areaIds)})
         -- 내가 넣은 공고는 뺀다. 장부(내 공고)와 같은 정의다 — 계정 업체의 투찰이 요약 revision 명단에 같은 개찰 시각으로 있으면 넣은
         -- 공고다. 그래서 한 회차는 두 목록 중 정확히 하나에 든다. 개찰 시각 등호가 연도 파티션을 하나로 줄인다 — 회차 id로 찾으면 회차마다
         -- 파티션 열둘을 훑는다(2026-12-14 운영 11월 측정).
         and not exists (
           select 1 from core.bid_submission mine
            where mine.auction_revision_id = summary.auction_revision_id
              and mine.opened_at = summary.opened_at
              and mine.supplier_party_id = any(${ids(query.supplierPartyIds)})
         )
         and not exists (
           select 1 from app.business_eat_observation observation
            where observation.auction_attempt_id = summary.auction_attempt_id
              and observation.registered_business_id = any(${ids(query.registeredBusinessIds)})
              and observation.submitted_amount is not null
         )
    ),
    ${ledgerRoundsCte(
      sql`area_rounds area_round
          cross join ${rounds.at(sql`area_round.auction_attempt_id`, (round) => sql`${round}.auction_revision_id = area_round.auction_revision_id`)} summary`,
      query,
      // 단독입찰 처리 방법은 회차마다 (공고, 최신 관측) 색인을 앞에서 한 줄만 읽는다. 집합 CTE(latestSoloBidCte)로 붙이면 planner가
      // CTE 행 수를 1로 보고 회차마다 CTE 전체를 다시 훑는다 — 2,518회차에서 0.9초였다(2026-12-19 운영 측정, #1151).
      latestSoloBidLateral(),
    )}
    select ${roundColumns}
      from rounds
     -- 명단을 관측하지 못한 회차는 낙찰을 가릴 수 없다. 이 목록은 결과가 나온 공고만이다.
     where rounds.roster_observed
     order by rounds.opened_at desc, rounds.auction_attempt_id desc
  `;
}

const roundColumns = sql`rounds.auction_attempt_id, rounds.opened_at, rounds.organization_id, rounds.organization_label,
           rounds.display_bid_no, rounds.title, rounds.base_amount::text as base_amount,
           nullif(rounds.planned_amount, 0)::text as planned_amount, rounds.currency,
           rounds.floor_rate::text as floor_rate, rounds.roster_observed, rounds.bidder_count,
           rounds.lowest_valid_rate::text as lowest_valid_rate, rounds.lowest_valid_amount::text as lowest_valid_amount,
           0 as own_bid_count, null::text as own_lowest_rate, null::text as own_lowest_amount, null::text as own_lowest_valid_rate,
           rounds.valid_supplier_count, rounds.solo_bid_code,
           rounds.award_supplier_party_id, rounds.award_rate::text as award_rate, rounds.award_amount::text as award_amount,
           rounds.winner_party_id, rounds.winner_label`;

/**
 * 한 쪽 회차의 낙찰 업체 후보와 참여 업체 수다. 낙찰 업체는 목록과 같은 장부 조각(`ledgerRoundsCte`의 낙찰 업체 lateral)이 고르므로 두
 * 읽기가 다른 업체를 고르지 않는다. 같은 읽기 스냅샷에서 부른다.
 */
export function roundWinnersQuery(rounds: RoundSummaryRelation, query: AreaAwardRoundQuery & { readonly auctionAttemptIds: readonly bigint[] }): SQL {
  return sql`
    with ${ledgerRoundsCte(
      sql`(
        select * from ${rounds.rows} page where page.auction_attempt_id = any(${ids(query.auctionAttemptIds)})
      ) summary`,
      query,
      latestSoloBidLateral(),
      true,
    )}
    select rounds.auction_attempt_id, rounds.winner_party_id, rounds.winner_label, participants.participant_count
      from rounds
      -- 회차마다 명단을 색인으로 센다. 회차 전체를 묶어 세고 붙이면 planner가 CTE 행 수를 1로 보고 회차마다 전체 집계를 다시 돈다.
      cross join lateral (
        select count(distinct bid.supplier_party_id)::integer as participant_count
          from core.bid_submission bid
         where bid.auction_revision_id = rounds.auction_revision_id
           and bid.opened_at = rounds.opened_at
      ) participants
  `;
}

export function roundAreasQuery(rounds: RoundSummaryRelation, auctionAttemptIds: readonly bigint[]): SQL {
  return sql`
    with ${eligibilityAreaCodeCte()}
    select summary.auction_attempt_id, code.code_value_id, code.code, code.scheme, code.label
      from ${rounds.rows} summary
      join core.auction_revision_code_value link
        on link.auction_revision_id = summary.auction_revision_id
       and link.role = ${ELIGIBILITY_AREA_ROLE}
      join eligibility_area_code code on code.code_value_id = link.code_value_id
     where summary.auction_attempt_id = any(${ids(auctionAttemptIds)})
     order by summary.auction_attempt_id, code.code
  `;
}

export function areaUseQuery(input: { readonly areaIds: readonly bigint[]; readonly usedSince: Temporal.Instant }): SQL {
  return sql`
    with ${eligibilityAreaCodeCte()}
    select code.code_value_id, code.code, code.scheme, code.label,
           coalesce(recent.last_announced_at >= ${input.usedSince.toString()}::timestamptz, false) as in_use
      from eligibility_area_code code
      left join lateral (
        select max(revision.announced_at) as last_announced_at
          from (
            select link.auction_revision_id
              from core.auction_revision_code_value link
             where link.code_value_id = code.code_value_id
               and link.role = ${ELIGIBILITY_AREA_ROLE}
             order by link.auction_revision_id desc
             limit ${AREA_USE_RECENT_REVISIONS}
          ) latest
          join core.auction_revision revision on revision.auction_revision_id = latest.auction_revision_id
      ) recent on true
     where code.code_value_id = any(${ids(input.areaIds)})
  `;
}

type RoundRow = Omit<FactRow, "supplier_party_id">;
type WinnerRow = Readonly<{
  auction_attempt_id: string | bigint;
  winner_party_id: string | bigint | null;
  winner_label: string | null;
  participant_count: number | string;
}>;
type CodeRow = Readonly<{ code_value_id: string | bigint; code: string; scheme: string; label: string | null }>;

function codeOf(row: CodeRow): CodeReferenceRecord {
  return { codeValueId: bigintValue(row.code_value_id), code: row.code, scheme: row.scheme, label: observedLabel(row.label) };
}

export class DrizzleAreaAwardsReader implements AreaAwardsReader {
  async findRounds(snapshot: TransactionHandle, query: AreaAwardRoundQuery): Promise<readonly AreaAwardRoundRecord[]> {
    const rounds = await roundSummaryOf(snapshot);
    if (rounds === null || query.areaIds.length === 0) return [];
    return (await rowsOf<RoundRow>(snapshot, areaAwardRoundsQuery(rounds, query))).map((row) => ({ round: roundFactOf(row) }));
  }

  async findRoundWinners(
    snapshot: TransactionHandle,
    query: AreaAwardRoundQuery & { readonly auctionAttemptIds: readonly bigint[] },
  ): Promise<ReadonlyMap<bigint, AreaRoundWinnerRecord>> {
    const byRound = new Map<bigint, AreaRoundWinnerRecord>();
    const rounds = await roundSummaryOf(snapshot);
    if (rounds === null || query.auctionAttemptIds.length === 0) return byRound;
    for (const row of await rowsOf<WinnerRow>(snapshot, roundWinnersQuery(rounds, query))) {
      byRound.set(bigintValue(row.auction_attempt_id), {
        winner: row.winner_party_id === null
          ? null
          : { supplierPartyId: bigintValue(row.winner_party_id), label: observedLabel(row.winner_label) },
        participantCount: Number(row.participant_count),
      });
    }
    return byRound;
  }

  async findRoundAreas(snapshot: TransactionHandle, auctionAttemptIds: readonly bigint[]): Promise<ReadonlyMap<bigint, readonly CodeReferenceRecord[]>> {
    const byRound = new Map<bigint, CodeReferenceRecord[]>();
    const rounds = await roundSummaryOf(snapshot);
    if (rounds === null || auctionAttemptIds.length === 0) return byRound;
    for (const row of await rowsOf<CodeRow & Readonly<{ auction_attempt_id: string | bigint }>>(snapshot, roundAreasQuery(rounds, auctionAttemptIds))) {
      const id = bigintValue(row.auction_attempt_id);
      byRound.set(id, [...byRound.get(id) ?? [], codeOf(row)]);
    }
    return byRound;
  }

  async findAreaUse(
    snapshot: TransactionHandle,
    input: { readonly areaIds: readonly bigint[]; readonly usedSince: Temporal.Instant },
  ): Promise<readonly AreaUseRecord[]> {
    if (input.areaIds.length === 0) return [];
    const rows = await rowsOf<CodeRow & Readonly<{ in_use: boolean }>>(snapshot, areaUseQuery(input));
    const byId = new Map(rows.map((row) => [bigintValue(row.code_value_id), { area: codeOf(row), inUse: row.in_use }]));
    return input.areaIds.flatMap((id) => byId.get(id) ?? []);
  }
}
