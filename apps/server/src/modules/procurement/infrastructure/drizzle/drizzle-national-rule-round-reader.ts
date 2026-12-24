/**
 * @module 책임: 지난 회차 전국 규칙 값의 재료 port를 회차 요약이 고른 개정본 마감 시각과 그 개정본 명단의 투찰 시각을 세는 한 문장으로
 * 구현한다(#1197). 서버는 core·mart를 읽기만 한다.
 */
import { sql, type SQL } from "drizzle-orm";

import type { NationalRuleRoundReader, NationalRuleRoundRecord } from "../../application/auction-model-value-cells";
import { roundSummaryOf, type RoundSummaryRelation } from "../../../../platform/database/round-summary/round-summary-relation";
import { bigintArrayLiteral } from "../../../../platform/database/sql-values";
import type { TransactionHandle } from "../../../../platform/database/unit-of-work";
import { rowsOf } from "./drizzle-auction-ledger-reader";
import { postgresInstant } from "./drizzle-auction-reader";
import { bigintValue } from "./postgres-row-values";

type PostgresTimestamp = Parameters<typeof postgresInstant>[0];

type RuleRow = Readonly<{
  auction_attempt_id: string | bigint;
  deadline_at: PostgresTimestamp;
  roster_submission_count: number | string | null;
  bids: number | string;
  bids_before_cutoff: number | string;
  bids_without_time: number | string;
}>;

/**
 * 명단은 회차 요약이 고정한 개정본의 투찰 줄 가운데 요약 개찰 시각과 같은 줄이다 — 장부가 명단을 고르는 규칙과 같고, 개찰 시각 등호가
 * 연도 분할을 하나로 줄인다. 요약은 PK(build, 회차)로 닿는다. 마감 1시간 전 경계는 같거나 이른 투찰을 넣는다 — 규칙 실험이 `남은 시간 ≥ 1`로 센 것과 같다. 철회 줄도 센다 — 그때 목록의 참여 수에 들어
 * 있던 투찰이고 철회 시각은 관측되지 않는다. 읽기 계획 검사(#375)가 같은 문장을 잰다.
 *
 * 명단 조건의 회차 열은 개정본 FK 짝이라 결과를 바꾸지 않는다. 그래도 두는 까닭은 planner 예상이다 — 개정본 열 하나로는 공고마다 명단이
 * 2,615줄로 잡혀 문장 비용이 JIT 문턱을 넘었고, 운영 DB에서 공고 100개를 물으면 285ms 가운데 270ms가 JIT 컴파일이었다(2026-12-21 EXPLAIN
 * ANALYZE). 회차 열을 함께 주면 예상이 공고마다 14줄로 내려가 JIT 없이 73ms였다.
 */
export function nationalRuleRoundsQuery(rounds: RoundSummaryRelation, auctionAttemptIds: readonly bigint[]): SQL {
  return sql`
      select summary.auction_attempt_id::text as auction_attempt_id, revision.deadline_at, revision.roster_submission_count,
             roster.bids, roster.bids_before_cutoff, roster.bids_without_time
        from ${rounds.rows} summary
        join core.auction_revision revision on revision.auction_revision_id = summary.auction_revision_id
        cross join lateral (
          select count(*)::int as bids,
                 count(*) filter (where bid.submitted_at <= revision.deadline_at - interval '1 hour')::int as bids_before_cutoff,
                 count(*) filter (where bid.submitted_at is null)::int as bids_without_time
            from core.bid_submission bid
           where bid.auction_revision_id = summary.auction_revision_id
             and bid.auction_attempt_id = summary.auction_attempt_id
             and bid.opened_at = summary.opened_at
        ) roster
       where summary.auction_attempt_id = any(${bigintArrayLiteral(auctionAttemptIds)}::bigint[])
         -- 격리된 회차는 화면이 읽지 않는다(EAT-199). 회차 사실 reader와 같은 규칙이다.
         and summary.quarantine_reason is null
         and summary.opened_at is not null`;
}

/**
 * 명단이 다 들어왔을 때만 센다. 개정본에 명단 수가 없거나(명단 미관측) 발행된 줄 수가 그 수와 다르거나 투찰 시각을 모르는 줄이 있으면 마감
 * 1시간 전 참여 수를 모른다 — 모르는 줄을 빼고 세면 실제보다 낮은 대역을 고른다(AGENTS 3). 명단 reader가 명단을 결함으로 막는 조건과 같다.
 */
function roundOf(row: RuleRow): NationalRuleRoundRecord {
  const expected = row.roster_submission_count === null ? null : Number(row.roster_submission_count);
  const complete = expected !== null && expected === Number(row.bids) && Number(row.bids_without_time) === 0;
  return {
    auctionAttemptId: bigintValue(row.auction_attempt_id),
    deadlineAt: postgresInstant(row.deadline_at),
    bidsBeforeCutoff: complete ? Number(row.bids_before_cutoff) : null,
  };
}

export class DrizzleNationalRuleRoundReader implements NationalRuleRoundReader {
  async find(snapshot: TransactionHandle, auctionAttemptIds: readonly bigint[]): Promise<readonly NationalRuleRoundRecord[]> {
    const rounds = await roundSummaryOf(snapshot);
    if (rounds === null || auctionAttemptIds.length === 0) return [];
    const rows = await rowsOf<RuleRow>(snapshot, nationalRuleRoundsQuery(rounds, auctionAttemptIds));
    return rows.map(roundOf);
  }
}
