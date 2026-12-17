/**
 * @module 책임: `내 지역 다른 공고` port를 참가제한지역 색인에서 출발하는 활성 회차 요약 집합 SQL(계정 투찰·관측 anti-join, 장부 회차 사실)과 코드
 * 사용 여부 SQL로 구현한다.
 *
 * 지역 회차는 30일 한 시도 묶음이 1천 건 안팎이라 단독입찰 처리 방법은 `latestSoloBidCte`로 한 번에 읽는다.
 */
import { sql, type SQL } from "drizzle-orm";

import type { CodeReferenceRecord } from "../../application/auction-reader";
import type { AreaAwardRoundQuery, AreaAwardRoundRecord, AreaAwardsReader, AreaUseRecord } from "../../application/area-awards-reader";
import { bigintArrayLiteral } from "../../../../platform/database/sql-values";
import type { TransactionHandle } from "../../../../platform/database/unit-of-work";
import type { Temporal } from "@eatbid/domain";
import { latestSoloBidCte, ledgerRoundsCte, roundFactOf, rowsOf, windowPredicate, type FactRow } from "./drizzle-auction-ledger-reader";
import { activeMartBuildId, ORG_ROUND_SUMMARY } from "./drizzle-mart-build-reader";
import { ELIGIBILITY_AREA_ROLE, eligibilityAreaCodeCte } from "./eligibility-area-sql";
import { bigintValue, observedLabel } from "./postgres-row-values";

const ids = (values: readonly bigint[]): SQL => sql`${bigintArrayLiteral(values)}::bigint[]`;

/**
 * 사용 여부를 가릴 때 코드마다 보는 최근 revision 수다. 색인(`code_value_id, auction_revision_id`)을 뒤에서 읽어 가장 늦게 들어온 revision부터
 * 본다 — 앞에서 훑으면 서울/전체처럼 44만 revision인 코드를 다 읽는다. 재처리·백필은 옛 공고를 새 id로 넣을 수 있어 하나만 보면 쓰이는
 * 코드를 옛 코드로 잘못 읽는다. 그래서 여럿을 보고 그중 가장 늦은 공고 시각을 쓴다. 쓰이는 코드는 매일 새 공고가 들어와 이 수 안에 든다.
 */
const AREA_USE_RECENT_REVISIONS = 200;

export function areaAwardRoundsQuery(query: AreaAwardRoundQuery): SQL {
  return sql`
    with area_rounds as materialized (
      select distinct summary.auction_attempt_id, summary.auction_revision_id
        from core.auction_revision_code_value link
        join core.auction_revision revision on revision.auction_revision_id = link.auction_revision_id
        join mart.org_round_summary summary
          on summary.build_id = ${activeMartBuildId(ORG_ROUND_SUMMARY)}
         and summary.auction_attempt_id = revision.auction_attempt_id
         and summary.auction_revision_id = link.auction_revision_id
       where link.code_value_id = any(${ids(query.areaIds)})
         and link.role = ${ELIGIBILITY_AREA_ROLE}
         and summary.quarantine_reason is null
         and summary.opened_at is not null
         and ${windowPredicate(sql`summary.opened_at`, query)}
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
    ), ${latestSoloBidCte(sql`select auction_attempt_id from area_rounds`)},
    ${ledgerRoundsCte(
      sql`area_rounds picked join mart.org_round_summary summary
            on summary.auction_attempt_id = picked.auction_attempt_id
           and summary.auction_revision_id = picked.auction_revision_id`,
      query,
      sql`left join latest_solo_bid solo_bid on solo_bid.auction_attempt_id = summary.auction_attempt_id`,
      true,
    )}
    select rounds.auction_attempt_id, rounds.opened_at, rounds.organization_id, rounds.organization_label,
           rounds.display_bid_no, rounds.title, rounds.base_amount::text as base_amount,
           nullif(rounds.planned_amount, 0)::text as planned_amount, rounds.currency,
           rounds.floor_rate::text as floor_rate, rounds.roster_observed, rounds.bidder_count,
           rounds.lowest_valid_rate::text as lowest_valid_rate,
           0 as own_bid_count, null::text as own_lowest_rate, null::text as own_lowest_valid_rate,
           rounds.valid_supplier_count, rounds.solo_bid_code,
           rounds.award_supplier_party_id, rounds.award_rate::text as award_rate,
           rounds.winner_party_id, rounds.winner_label,
           participants.participant_count
      from rounds
      -- 회차마다 명단을 색인으로 센다. 회차 전체를 묶어 세고 붙이면 planner가 CTE 행 수를 1로 보고 회차마다 전체 집계를 다시 돈다(같은 측정).
      cross join lateral (
        select count(distinct bid.supplier_party_id)::integer as participant_count
          from core.bid_submission bid
         where bid.auction_revision_id = rounds.auction_revision_id
           and bid.opened_at = rounds.opened_at
      ) participants
     -- 명단을 관측하지 못한 회차는 낙찰을 가릴 수 없다. 이 목록은 결과가 나온 공고만이다.
     where rounds.roster_observed
     order by rounds.opened_at desc, rounds.auction_attempt_id desc
  `;
}

export function roundAreasQuery(auctionAttemptIds: readonly bigint[]): SQL {
  return sql`
    with ${eligibilityAreaCodeCte()}
    select summary.auction_attempt_id, code.code_value_id, code.code, code.scheme, code.label
      from mart.org_round_summary summary
      join core.auction_revision_code_value link
        on link.auction_revision_id = summary.auction_revision_id
       and link.role = ${ELIGIBILITY_AREA_ROLE}
      join eligibility_area_code code on code.code_value_id = link.code_value_id
     where summary.build_id = ${activeMartBuildId(ORG_ROUND_SUMMARY)}
       and summary.auction_attempt_id = any(${ids(auctionAttemptIds)})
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

type RoundRow = Omit<FactRow, "supplier_party_id"> & Readonly<{ participant_count: number | string }>;
type CodeRow = Readonly<{ code_value_id: string | bigint; code: string; scheme: string; label: string | null }>;

function codeOf(row: CodeRow): CodeReferenceRecord {
  return { codeValueId: bigintValue(row.code_value_id), code: row.code, scheme: row.scheme, label: observedLabel(row.label) };
}

export class DrizzleAreaAwardsReader implements AreaAwardsReader {
  async findRounds(snapshot: TransactionHandle, query: AreaAwardRoundQuery): Promise<readonly AreaAwardRoundRecord[]> {
    if (query.areaIds.length === 0) return [];
    return (await rowsOf<RoundRow>(snapshot, areaAwardRoundsQuery(query))).map((row) => ({
      round: roundFactOf(row, true),
      participantCount: Number(row.participant_count),
    }));
  }

  async findRoundAreas(snapshot: TransactionHandle, auctionAttemptIds: readonly bigint[]): Promise<ReadonlyMap<bigint, readonly CodeReferenceRecord[]>> {
    const byRound = new Map<bigint, CodeReferenceRecord[]>();
    if (auctionAttemptIds.length === 0) return byRound;
    for (const row of await rowsOf<CodeRow & Readonly<{ auction_attempt_id: string | bigint }>>(snapshot, roundAreasQuery(auctionAttemptIds))) {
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
