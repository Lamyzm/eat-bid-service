/**
 * @module 책임: 공고별 재생 값의 회차 사실 port를 활성 회차 요약(`mart.org_round_summary`)을 PK로 읽는 한 문장으로 구현한다(#1175).
 *
 * 장부 사실 SQL(`drizzle-auction-ledger-reader.ts`)은 명단·낙찰 결정까지 세는 무거운 문장이다. 재생 값에 드는 것은 하한율·기초금액·개찰
 * 시각뿐이라 같은 build·같은 격리 규칙으로 그 세 열만 읽는다. 서버는 mart를 읽기만 한다.
 */
import { sql, type SQL } from "drizzle-orm";

import type {
  ReplayAuctionFactReader,
  ReplayAuctionFactRecord,
  ReplayAuctionFactsRecord,
} from "../../application/my-auction-replay-values";
import { bigintArrayLiteral } from "../../../../platform/database/sql-values";
import type { TransactionHandle } from "../../../../platform/database/unit-of-work";
import { rowsOf } from "./drizzle-auction-ledger-reader";
import { postgresInstant } from "./drizzle-auction-reader";
import { activeMartBuildId, ORG_ROUND_SUMMARY } from "./drizzle-mart-build-reader";
import { bidRateValue, bigintValue, moneyValue } from "./postgres-row-values";

type PostgresTimestamp = Parameters<typeof postgresInstant>[0];

type FactRow = Readonly<{
  round_summary_build_id: string | bigint | null;
  auction_attempt_id: string | bigint | null;
  opened_at: PostgresTimestamp;
  base_amount: string | null;
  planned_amount: string | null;
  currency: string | null;
  floor_rate: string | null;
}>;

/**
 * 활성 build를 한 줄로 먼저 세우고 물은 회차를 left join한다. 물은 회차가 하나도 요약에 없어도 build 번호는 응답 근거로 남는다. 요약은
 * PK(build, 회차)로 닿는다. 읽기 계획 검사(#375)가 같은 문장을 잰다.
 */
export function replayAuctionFactsQuery(auctionAttemptIds: readonly bigint[]): SQL {
  return sql`
      select active.build_id::text as round_summary_build_id,
             summary.auction_attempt_id::text as auction_attempt_id, summary.opened_at,
             summary.base_amount::text as base_amount, summary.currency, summary.floor_rate::text as floor_rate,
             -- 예정가격 0은 eaT가 추첨 전·유찰 회차에 보내는 값이라 금액이 아니다(domain-and-data). 모름으로 읽는다.
             nullif(summary.planned_amount, 0)::text as planned_amount
        from (select ${activeMartBuildId(ORG_ROUND_SUMMARY)} as build_id) active
        left join mart.org_round_summary summary
          on summary.build_id = active.build_id
         and summary.auction_attempt_id = any(${bigintArrayLiteral(auctionAttemptIds)}::bigint[])
         -- 격리된 회차는 화면이 읽지 않는다(EAT-199). 장부와 같은 규칙이다.
         and summary.quarantine_reason is null`;
}

function roundOf(row: FactRow): ReplayAuctionFactRecord | null {
  if (row.auction_attempt_id === null) return null;
  if (row.base_amount === null || row.currency === null) throw new TypeError("회차 요약 기초금액이 비어 있다");
  return {
    auctionAttemptId: bigintValue(row.auction_attempt_id),
    openedAt: postgresInstant(row.opened_at),
    floorRate: bidRateValue(row.floor_rate),
    baseAmount: moneyValue(row.base_amount, row.currency, true),
    plannedAmount: moneyValue(row.planned_amount, row.currency, false),
  };
}

export class DrizzleReplayAuctionFactReader implements ReplayAuctionFactReader {
  async find(snapshot: TransactionHandle, auctionAttemptIds: readonly bigint[]): Promise<ReplayAuctionFactsRecord> {
    if (auctionAttemptIds.length === 0) return { roundSummaryBuildId: null, rounds: [] };
    const rows = await rowsOf<FactRow>(snapshot, replayAuctionFactsQuery(auctionAttemptIds));
    const build = rows[0]?.round_summary_build_id ?? null;
    return {
      roundSummaryBuildId: build === null ? null : bigintValue(build),
      rounds: rows.flatMap((row) => {
        const round = roundOf(row);
        return round === null ? [] : [round];
      }),
    };
  }
}
