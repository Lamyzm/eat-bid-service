/**
 * @module 책임: 넣을 공고 바뀐 줄 port를 보낸 build의 남음 확인과 두 build의 열린 공고 anti-join(`auction_attempt_id`) SQL로 구현한다.
 *
 * anti-join은 보낸 build의 행을 `(build_id, auction_attempt_id, observed_at)` 유일 색인으로 찾는다. 열림·조건은 목록과 같은 `openRowsCte`라 조건 밖의
 * 새 줄이 끼지 않는다.
 */
import { sql, type SQL } from "drizzle-orm";

import type { BidBoardArrivalQuery, BidBoardArrivalReader, BidBoardArrivals } from "../../application/bid-board-arrival-reader";
import { bigintArrayLiteral } from "../../../../platform/database/sql-values";
import { postgresInstant, type AuctionReadDatabase } from "./drizzle-auction-reader";
import { activeMartBuildId } from "./drizzle-mart-build-reader";
import { OPEN_AUCTION_SNAPSHOT, openRowsCte } from "./open-auction-queries";
import { bigintValue } from "./postgres-row-values";

type PostgresTimestamp = Parameters<typeof postgresInstant>[0];

type BuildRow = Readonly<{ active_build_id: string | bigint | null; since_present: boolean }>;
type ArrivalRow = Readonly<{ auction_attempt_id: string | bigint; first_visible_at: PostgresTimestamp }>;

/**
 * 보낸 build를 비교할 수 있는지다. 이 mart의 build이고, 활성이거나 물러났으며, 행이 남아 있어야 한다 — 회수(`retain_until`)는 build 원장 줄을
 * 남기고 행만 지우므로 원장 상태만 보면 지워진 build와 anti-join해 활성 build 전부를 새 줄로 낸다.
 */
export function arrivalBuildQuery(sinceBuildId: bigint): SQL {
  return sql`
    select ${activeMartBuildId(OPEN_AUCTION_SNAPSHOT)} as active_build_id,
           exists (
             select 1 from mart.build since
              where since.build_id = ${sinceBuildId}::bigint
                and since.mart_name = ${OPEN_AUCTION_SNAPSHOT}
                and since.status in ('active', 'superseded')
                and exists (select 1 from mart.open_auction_snapshot row where row.build_id = since.build_id)
           ) as since_present
  `;
}

export function arrivalRowsQuery(query: BidBoardArrivalQuery): SQL {
  const areas = query.open.eligibilityAreaCodeValueIds ?? [];
  const arrived = sql`,
    arrived as (
      select open_rows.auction_attempt_id, open_rows.first_visible_at
        from open_rows
       where open_rows.closes_at < ${query.closesBefore.toString()}::timestamptz
         -- 사업장 지역이 없으면 목록이 없다. 빈 지역은 reader에서 "지역 미관측 공고만"이라 여기서 끊는다.
         and cardinality(${bigintArrayLiteral(areas)}::bigint[]) > 0
         and not exists (
           select 1 from mart.open_auction_snapshot since
            where since.build_id = ${query.sinceBuildId}::bigint
              and since.auction_attempt_id = open_rows.auction_attempt_id
         )
    )`;
  return sql`
    ${openRowsCte({ ...query.open, cursor: null, limit: query.limit }, arrived)}
    select arrived.auction_attempt_id, arrived.first_visible_at
      from arrived
     order by arrived.first_visible_at desc nulls last, arrived.auction_attempt_id asc
     limit ${query.limit + 1}
  `;
}

export class DrizzleBidBoardArrivalReader implements BidBoardArrivalReader {
  constructor(private readonly database: AuctionReadDatabase) {}

  async listArrivals(query: BidBoardArrivalQuery): Promise<BidBoardArrivals> {
    const buildResult = await this.database.execute(arrivalBuildQuery(query.sinceBuildId));
    const build = Array.isArray(buildResult) ? buildResult[0] as BuildRow | undefined : undefined;
    if (build === undefined || build.active_build_id === null || !build.since_present) return { kind: "unknown-build" };
    const throughBuildId = bigintValue(build.active_build_id);
    if (throughBuildId === query.sinceBuildId) return { kind: "rows", ids: [], throughBuildId };
    // 두 문장 사이에 활성 build가 바뀌면 이번 줄은 더 새 build에서 오고 `throughBuildId`는 한 칸 앞이다. 다음 요청이 같은 줄을 한 번 더
    // 받을 뿐이고(화면이 id로 겹침을 지운다) 줄을 놓치지는 않는다.
    const rowsResult = await this.database.execute(arrivalRowsQuery(query));
    const rows = Array.isArray(rowsResult) ? rowsResult as ArrivalRow[] : [];
    if (rows.length > query.limit) return { kind: "too-many" };
    return {
      kind: "rows",
      ids: rows.map((row) => ({ auctionAttemptId: bigintValue(row.auction_attempt_id), arrivedAt: postgresInstant(row.first_visible_at) })),
      throughBuildId,
    };
  }
}
