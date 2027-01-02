/**
 * @module 책임: mart 조회가 활성 build 하나만 읽도록 하는 SQL 조각과 그 build의 계보 행 매핑을 소유한다.
 *
 * mart 셋이 같은 조회를 쓰므로 회차 이력 어댑터가 이것을 혼자 갖지 않는다.
 */
import { sql, type SQL } from "drizzle-orm";
import { martCoverageSchema, type MartCoverage } from "@eatbid/contracts";
import type { Temporal } from "@eatbid/domain";
import { ROUND_SUMMARY_MART } from "../../../../platform/database/round-summary/round-summary-source";
import type { MartBuildLineage } from "../../application/mart-build-lineage";
import { buildItemWordsVersion } from "../../shared/item-reading/infrastructure/drizzle/item-reading-sql";
import { postgresInstant, type AuctionReadDatabase } from "./drizzle-auction-reader";
import { bigintValue } from "./postgres-row-values";

/** 결정 화면의 회차 요약 mart 이름이다. 이 이름으로 활성 build를 고르는 조회가 둘 이상이다. */
export const ORG_ROUND_SUMMARY = ROUND_SUMMARY_MART;

// `mart.build`의 partial unique index가 mart마다 활성 build를 하나로 강제하므로 이 하위 질의는
// 행을 하나 또는 0개만 돌려준다. 아직 빌드된 적이 없으면 null이고, 그때 목록은 비어야 한다.
// 빈 목록은 오류가 아니라 파생물이 아직 만들어지지 않은 정상 상태다(ADR 0011, ADR 0034).
export function activeMartBuildId(martName: string): SQL {
  return sql`(select active.build_id from mart.build as active
              where active.mart_name = ${martName} and active.status = 'active')`;
}

type PostgresTimestamp = Parameters<typeof postgresInstant>[0];

type MartBuildLineageRow = Readonly<{
  mart_name: string;
  build_id: string | bigint;
  source_release_id: string;
  calc_version: string;
  computed_at: PostgresTimestamp;
  region_scheme: string | null;
  coverage: string | null;
  item_words_version?: string | null;
}>;

/**
 * 나쁜 순서다. 코호트에 여러 행이 걸리면 화면은 가장 나쁜 값을 봐야 하며, 판정 순서가 여러 조회에
 * 흩어지면 같은 build가 조회마다 다른 보유율을 낸다. 열을 인자로 받는 이유는 분포 조회가 별칭 붙은
 * 열로 같은 순서를 다시 쓰기 때문이다.
 */
export function worstCoverageOrder(column: SQL): SQL {
  return sql`
    case ${column}
      when 'none' then 0
      when 'unknown' then 1
      when 'partial' then 2
      else 3
    end
  `;
}

const WORST_COVERAGE_ORDER = worstCoverageOrder(sql`coverage`);

export function coverageValue(value: string | null): MartCoverage | null {
  if (value === null) return null;
  const parsed = martCoverageSchema.safeParse(value);
  // 계약이 모르는 보유율 값은 화면이 해석할 수 없다. 조용히 complete로 떨어뜨리는 대신 끊는다.
  if (!parsed.success) throw new TypeError(`Database mart coverage ${value} is not a known verdict`);
  return parsed.data;
}

/**
 * 활성 build가 읽은 봉인 입력의 기준 시각이다. 계보 record와 함께 두지 않는 이유는 스냅샷을 발급하는
 * 조회가 분석 하나뿐인데, 이 열을 공유 record에 더하면 mart를 읽는 모든 어댑터가 쓰지도 않는 값을
 * 같이 들고 다니게 되기 때문이다. 같은 한 행을 보므로 계보와 같은 build를 가리킨다.
 */
export async function readActiveMartBuildAsOf(
  database: AuctionReadDatabase,
  martName: string,
): Promise<Temporal.Instant | null> {
  const result = await database.execute(sql`
    select build.as_of from mart.build build
     where build.mart_name = ${martName} and build.status = 'active'`);
  const rows = Array.isArray(result) ? result as ReadonlyArray<{ as_of: PostgresTimestamp }> : [];
  const row = rows[0];
  return row === undefined ? null : postgresInstant(row.as_of);
}

/**
 * `withItemWords`는 읽어 낸 품목으로 거르거나 센 조회만 켠다. 그 build가 글을 읽지 않았으면 품목 건수가 eaT 품목만의 수라서, 응답이 그 사실을 함께
 * 말해야 한다(ADR 0138 결정 11). 켜지 않은 조회의 SQL과 record는 옛 꼴 그대로다.
 */
export async function readActiveMartBuildLineage(
  database: AuctionReadDatabase,
  martName: string,
  withItemWords = false,
): Promise<MartBuildLineage | null> {
  return (await readActiveMartBuildLineages(database, [martName], withItemWords)).get(martName) ?? null;
}

/**
 * 한 조회가 mart 둘 이상을 읽을 때 그 계보를 한 문장으로 읽는다. 따로 물으면 요청마다 SQL이 mart 수만큼 늘고, 두 문장 사이에 build가 바뀔 수 있다.
 * 활성 build가 없는 mart는 결과에 없다.
 */
export async function readActiveMartBuildLineages(
  database: AuctionReadDatabase,
  martNames: readonly string[],
  withItemWords = false,
): Promise<ReadonlyMap<string, MartBuildLineage>> {
  const result = await database.execute(sql`
    select
      build.mart_name,
      build.build_id,
      build.source_release_id,
      build.calc_version,
      build.computed_at,
      build.region_scheme,
      (select worst.coverage
         from mart.build_coverage worst
        where worst.build_id = build.build_id
        order by ${WORST_COVERAGE_ORDER}
        limit 1) as coverage
      ${withItemWords ? sql`, ${buildItemWordsVersion(sql`build.build_id`)} as item_words_version` : sql``}
    from mart.build build
    where build.mart_name in (${sql.join(martNames.map((martName) => sql`${martName}`), sql`, `)}) and build.status = 'active'
  `);
  const rows = Array.isArray(result) ? result as ReadonlyArray<MartBuildLineageRow> : [];
  return new Map(rows.map((row) => [row.mart_name, lineageOf(row, withItemWords)]));
}

function lineageOf(row: MartBuildLineageRow, withItemWords: boolean): MartBuildLineage {
  const computedAt = postgresInstant(row.computed_at);
  // `status = 'active'`는 `computed_at is not null`을 이미 요구한다. 그래도 없으면 계보가 깨진 것이다.
  if (computedAt === null) throw new TypeError("Active mart build has no computed timestamp");
  return {
    buildId: bigintValue(row.build_id),
    sourceReleaseId: row.source_release_id,
    calcVersion: row.calc_version,
    computedAt,
    coverage: coverageValue(row.coverage),
    regionScheme: row.region_scheme,
    ...(withItemWords ? { itemWordsVersion: row.item_words_version ?? null } : {}),
  };
}
