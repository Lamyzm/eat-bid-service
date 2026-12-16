/**
 * @module 책임: 전국 낙찰 옅은 점 port를 활성 `eligibility_round` build 하나 위의 SQL 한 문장(점 표본·품목 칸 건수·달별 가운데·표본 수)으로
 * 구현한다.
 *
 * 계보를 먼저 읽고 그 build id를 문장에 그대로 넘긴다(지역 점과 같은 이유 — 문장이 따로 활성 build를 고르면 그 사이 활성화가 끼어든다).
 * 점·건수·가운데를 한 문장으로 내는 까닭은 회차 CTE 하나를 한 번만 훑기 위해서다 — 전국 12달 낙찰이 14만 회차 안팎이라 문장마다 같은 회차를
 * 다시 모으면 그만큼 다시 읽고, 문장 사이에 회차 요약 build가 바뀌면 칸 건수와 점이 다른 품목 표를 본다.
 *
 * 품목은 `eligibility_round.item_class_code_value_id`가 아니라 활성 회차 요약 build의 품목 다리표(`org_round_summary_item`)로 가른다. 앞의 열은
 * 원자 매핑이 없던 기간(2025-10~2026-08)이 비어 있고, 다리표는 원문 품목 라벨에서 만들어 그 기간도 채워져 있다.
 */
import { sql, type SQL } from "drizzle-orm";
import { auctionItemAtomSchema } from "@eatbid/contracts";

import { instantOf, UTC_INSTANT_FORMAT } from "../../../account/infrastructure/drizzle/account-sql";
import { bigintArrayLiteral, textArrayLiteral } from "../../../../platform/database/sql-values";
import type {
  AwardItemCell,
  NationalAwardFacetRecord,
  NationalAwardItemFilter,
  NationalAwardMonthlyRecord,
  NationalAwardPointRecord,
  NationalAwardPointsQuery,
  NationalAwardPointsRead,
  NationalAwardPointsReader,
} from "../../application/national-award-points-reader";
import { kstDate } from "../../domain/kst-day";
import { KST_TIME_ZONE, kstMonth } from "../../domain/kst-month";
import { percentagePointDifference } from "../../domain/percentage-point-difference";
import { boundsCte, ELIGIBILITY_ROUND, inPeriod } from "./drizzle-award-points-reader";
import type { AuctionReadDatabase } from "./drizzle-auction-reader";
import { activeMartBuildId, ORG_ROUND_SUMMARY, readActiveMartBuildLineage } from "./drizzle-mart-build-reader";
import { itemAtomCte } from "./open-auction-queries";

/** SQL 안에서 "품목 제한 없음" 칸을 가리키는 글이다. 원자 코드는 한글 낱말이라 빈 글과 겹치지 않는다. */
const UNRESTRICTED = "";

type NationalRow = Readonly<{
  kind: "facet" | "monthly" | "sample" | "point";
  item: string | null;
  month: string | null;
  row_count: string | number | null;
  median: string | null;
  opened_at: string | null;
  above_floor_pp: string | null;
  from_kst: string | null;
  through_kst: string | null;
}>;

async function rowsOf<Row>(database: AuctionReadDatabase, query: SQL): Promise<Row[]> {
  const result = await database.execute(query);
  return Array.isArray(result) ? result as Row[] : [];
}

/**
 * 조건의 낙찰 회차다. 한 회차가 여러 지역에 열리면 지역마다 줄이라 회차 번호로 묶어 한 줄로 만든다 — 그 줄들은 개찰 시각·하한선 위 %p가
 * 같으므로 `min`은 고르는 것이지 섞는 것이 아니다. `distinct on` 대신 묶음을 쓰는 까닭은 14만 줄 정렬 없이 hash로 묶게 하려는 것이다.
 */
function roundsCte(buildId: bigint, query: NationalAwardPointsQuery): SQL {
  const area = query.areaCodeValueIds === null
    ? sql``
    : sql`and round_row.eligibility_area_code_value_id = any(${bigintArrayLiteral(query.areaCodeValueIds)}::bigint[])`;
  return sql`
    rounds as materialized (
      select round_row.auction_attempt_id,
             min(round_row.opened_at) as opened_at,
             min(round_row.above_floor_pp) as above_floor_pp
        from bounds
        join mart.eligibility_round round_row
          on round_row.build_id = ${buildId}
         ${area}
         and round_row.result = 'awarded'
         and round_row.above_floor_pp is not null
         and ${inPeriod(query.period)}
       group by round_row.auction_attempt_id
    )`;
}

/**
 * 회차마다의 품목 칸 줄이다. 원자가 붙은 회차는 원자마다 한 줄, 회차 요약 행은 있는데 다리 행이 없는 회차는 제한 없음 한 줄, 회차 요약 행이
 * 없는 회차는 줄이 없다(품목을 말할 재료가 없음).
 *
 * 회차 요약에서 다리표로 `left join`해 한 번의 PK 짚기로 "요약 있음"과 "다리 없음"을 함께 안다. `offset 0`은 이 부분질의를 바깥 join으로
 * 끌어올리지 못하게 하는 울타리다 — 끌어올리면 planner가 회차 요약 build 전체(운영 200만 줄)와 다리표 build 전체를 hash join할 수 있는데,
 * 회차마다 PK·`org_round_summary_item_pkey`로 짚는 편이 14만 회차에서 읽는 행이 훨씬 적다. 원자 코드는 바깥에서 작은 `item_atom`과
 * 잇는다. 원자 체계 밖의 다리 코드(있으면 안 됨)는 어느 칸에도 들지 않는다.
 */
function cellsCte(): SQL {
  return sql`
    cells as materialized (
      select round.auction_attempt_id, round.opened_at, round.above_floor_pp,
             case when tagged.item_code_value_id is null then ${UNRESTRICTED} else atom.code end as item
        from rounds round
        cross join lateral (
          select bridge.item_code_value_id
            from mart.org_round_summary summary
            left join mart.org_round_summary_item bridge
              on bridge.build_id = summary.build_id
             and bridge.auction_attempt_id = summary.auction_attempt_id
           where summary.build_id = ${activeMartBuildId(ORG_ROUND_SUMMARY)}
             and summary.auction_attempt_id = round.auction_attempt_id
          offset 0
        ) tagged
        left join item_atom atom on atom.code_value_id = tagged.item_code_value_id
    )`;
}

/** 품목 거름을 지난 회차다. 칸은 OR이다 — 고른 칸 중 하나라도 붙은 회차가 남는다. */
function matchedCte(filter: NationalAwardItemFilter): SQL {
  if (filter.kind === "all") return sql`matched as (select round.* from rounds round)`;
  const chosen = [...filter.atoms, ...(filter.unrestricted ? [UNRESTRICTED] : [])];
  return sql`
    matched as (
      select round.*
        from rounds round
       where exists (
         select 1 from cells cell
          where cell.auction_attempt_id = round.auction_attempt_id
            and cell.item = any(${textArrayLiteral(chosen)}::text[]))
    )`;
}

/**
 * 품목 칸 × KST 달의 가운데와 건수다(품목 거름 없이). 가운데는 `percentile_cont(0.5)`와 같은 값(짝수 표본이면 가운데 두 값의 평균)을
 * numeric으로 정확히 셈한다 — `percentile_cont`는 double precision만 받아 두 값 평균이 소수 다섯째 5에서 이진 오차로 반올림 방향이 흔들린다.
 * 아래쪽 가운데(`percentile_disc` 오름차순)와 위쪽 가운데(내림차순)의 평균이라 소수 다섯째는 0 또는 5뿐이고, `round(…, 4)`가 numeric 규칙대로
 * 0에서 먼 쪽으로 올려 `above_floor_pp`(numeric 9,4)와 같은 소수 넷째로 맞춘다.
 */
function monthlyBranch(): SQL {
  return sql`
    union all
    select 'monthly', cell.item, to_char(cell.opened_at at time zone ${KST_TIME_ZONE}, 'YYYY-MM'), count(*),
           round((percentile_disc(0.5) within group (order by cell.above_floor_pp)
                + percentile_disc(0.5) within group (order by cell.above_floor_pp desc)) / 2, 4)::text,
           null, null, null, null
      from cells cell
     where cell.item is not null
     group by 2, 3`;
}

/**
 * 한 문장이다. 줄 종류(`kind`)가 넷이다: 품목 칸 건수(`facet`), 달별 가운데(`monthly`, 요청 때만), 표본 수와 기간 경계(`sample`, bounds가
 * 있으면 언제나 한 줄), 점(`point`). 점은 지금 조건 회차를 `hashint8(회차 번호)` 순으로 상한까지 자른다 — 개찰 순으로 자르면 앞쪽 달이 통째로
 * 빠진다. 해시가 같은 회차는 회차 번호로 갈라 같은 build·같은 조건이면 늘 같은 표본이다.
 */
export function nationalAwardPointsQuery(buildId: bigint, query: NationalAwardPointsQuery): SQL {
  const from = query.period === "12m" ? sql`bounds.from_12m` : sql`bounds.from_6m`;
  return sql`
    with ${boundsCte(buildId)},
    ${itemAtomCte()},
    ${roundsCte(buildId, query)},
    ${cellsCte()},
    ${matchedCte(query.itemFilter)}
    select 'facet' as kind, cell.item, null as month, count(*) as row_count, null as median,
           null as opened_at, null as above_floor_pp, null as from_kst, null as through_kst
      from cells cell
     where cell.item is not null
     group by cell.item
    ${query.monthly ? monthlyBranch() : sql``}
    union all
    select 'sample', null, null, (select count(*) from matched), null, null, null,
           to_char(${from}, 'YYYY-MM-DD'), to_char(bounds.through, 'YYYY-MM-DD')
      from bounds
    union all
    select 'point', null, null, null, null,
           to_char(sampled.opened_at at time zone 'utc', ${UTC_INSTANT_FORMAT}), sampled.above_floor_pp::text, null, null
      from (
        select matched.opened_at, matched.above_floor_pp
          from matched
         order by hashint8(matched.auction_attempt_id), matched.auction_attempt_id
         limit ${query.limit}
      ) sampled`;
}

function cellOf(item: string): AwardItemCell | null {
  if (item === UNRESTRICTED) return { kind: "unrestricted" };
  const parsed = auctionItemAtomSchema.safeParse(item);
  // 원자 체계에 계약이 모르는 아홉째 낱말이 생기면 칸을 지어내지 않고 뺀다. 빌더 어휘(`read_item_label`)가 닫혀 있어 지금은 생기지 않는다.
  return parsed.success ? { kind: "atom", atom: parsed.data } : null;
}

const count = (value: string | number | null): number => Number(value ?? 0);

export class DrizzleNationalAwardPointsReader implements NationalAwardPointsReader {
  constructor(private readonly database: AuctionReadDatabase) {}

  async read(query: NationalAwardPointsQuery): Promise<NationalAwardPointsRead> {
    const lineage = await readActiveMartBuildLineage(this.database, ELIGIBILITY_ROUND);
    if (lineage === null) return { kind: "no-build" };
    const rows = await rowsOf<NationalRow>(this.database, nationalAwardPointsQuery(lineage.buildId, query));
    const sample = rows.find((row) => row.kind === "sample");
    // 활성 build 행이 계보 읽기 뒤에 사라졌다(회수). 다른 build의 점을 섞지 않고 아직 없는 상태로 낸다.
    if (sample === undefined || sample.from_kst === null || sample.through_kst === null) return { kind: "no-build" };
    const points: NationalAwardPointRecord[] = [];
    const facets: NationalAwardFacetRecord[] = [];
    const monthly: NationalAwardMonthlyRecord[] = [];
    for (const row of rows) {
      if (row.kind === "point" && row.opened_at !== null && row.above_floor_pp !== null) {
        points.push({ openedAt: instantOf(row.opened_at), aboveFloorPp: percentagePointDifference(row.above_floor_pp) });
        continue;
      }
      const item = row.item === null ? null : cellOf(row.item);
      if (item === null) continue;
      if (row.kind === "facet") facets.push({ item, count: count(row.row_count) });
      if (row.kind === "monthly" && row.month !== null && row.median !== null) {
        monthly.push({ item, month: kstMonth(row.month), medianAboveFloorPp: percentagePointDifference(row.median), count: count(row.row_count) });
      }
    }
    return {
      kind: "read",
      lineage,
      bounds: { fromKst: kstDate(sample.from_kst), throughKst: kstDate(sample.through_kst) },
      points,
      facets,
      monthly: query.monthly ? monthly : null,
      sampleCount: count(sample.row_count),
    };
  }
}
