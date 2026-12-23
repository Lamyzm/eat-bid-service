/**
 * @module 책임: 지역·기관 낙찰 점 port를 활성 `eligibility_round` build 하나의 범위 SQL(점 한 번, 조건 칸 건수 한 번)로 구현한다.
 *
 * 계보를 먼저 읽고 그 build id를 두 문장에 그대로 넘긴다 — 두 문장이 각자 활성 build를 고르면 그 사이 활성화가 끼어 점과 건수가 다른 build를
 * 본다. 기간 경계는 dataplane 지역 요약(`eligibility_round_summary.py`)과 같은 식(build `as_of`의 KST 날짜에서 N달 빼고 하루 더함)이다.
 *
 * 기관 범위는 이 mart에 기관 색인이 없어 그 기관의 회차 번호를 회차 요약의 기관 색인으로 먼저 고르고, 이 mart는 PK(build, 회차)로만 짚는다 —
 * build 하나를 통째로 훑지 않는다. 한 회차가 여러 지역에 열리면 지역마다 줄이라 점은 회차마다 하나로, 건수는 회차 수로 센다.
 */
import { sql, type SQL } from "drizzle-orm";
import { CODE_SCHEME_NAMES } from "@eatbid/contracts";
import { baseAmountWithin } from "../../shared/base-amount-near/infrastructure/drizzle/base-amount-range-sql";

import { instantOf, UTC_INSTANT_FORMAT } from "../../../account/infrastructure/drizzle/account-sql";
import { bigintArrayLiteral } from "../../../../platform/database/sql-values";
import type {
  AwardPointCounts,
  AwardPointPeriod,
  AwardPointPeriodBounds,
  AwardPointRecord,
  AwardPointsQuery,
  AwardPointsRead,
  AwardPointsReader,
  AwardPointsScope,
} from "../../application/award-points-reader";
import { kstDate } from "../../domain/kst-day";
import { percentagePointDifference } from "../../domain/percentage-point-difference";
import type { AuctionReadDatabase } from "./drizzle-auction-reader";
import { activeMartBuildId, ORG_ROUND_SUMMARY, readActiveMartBuildLineage } from "./drizzle-mart-build-reader";
import { bidRateValue, bigintValue, moneyValue } from "./postgres-row-values";

export const ELIGIBILITY_ROUND = "eligibility_round";

type BoundsRow = Readonly<{
  from_12m: string;
  from_6m: string;
  through: string;
  count_12m: string | number;
  count_6m: string | number;
  floor_rate_toggled: string | number;
  base_amount_toggled: string | number;
}>;

type PointRow = Readonly<{
  auction_attempt_id: string | bigint;
  organization_id: string | bigint;
  opened_at: string;
  above_floor_pp: string;
  base_amount: string | null;
  currency: string | null;
  floor_rate: string | null;
}>;

async function rowsOf<Row>(database: AuctionReadDatabase, query: SQL): Promise<Row[]> {
  const result = await database.execute(query);
  return Array.isArray(result) ? result as Row[] : [];
}

/** 거름 하나를 켠 꼴이다. 꺼졌으면 참이다. 하한율·기초금액을 관측하지 못한 회차는 켠 거름에 걸리지 않는다(추측해 넣지 않음). */
function floorRatePredicate(query: AwardPointsQuery, applied: boolean): SQL {
  if (query.floorRate === null || !applied) return sql`true`;
  return sql`round_row.floor_rate = ${query.floorRate.value}::numeric`;
}

function baseAmountPredicate(query: AwardPointsQuery, applied: boolean): SQL {
  if (query.baseAmount === null || !applied) return sql`true`;
  return baseAmountWithin(sql`round_row.base_amount`, query.baseAmount.value);
}

/**
 * 범위 안의 회차를 build 안에서 짚는 술어다. 기관은 미리 고른 회차 번호(`organizationAttempts`)를 PK로 짚고 기관 열로 한 번 더 닫는다 —
 * 회차 요약 build가 다른 시각의 것이어도 남의 기관 회차가 섞이지 않는다.
 */
function scopePredicate(scope: AwardPointsScope, organizationAttempts: readonly bigint[]): SQL {
  if (scope.kind === "area") return sql`round_row.eligibility_area_code_value_id = ${scope.areaCodeValueId}`;
  return sql`round_row.auction_attempt_id = any(${bigintArrayLiteral(organizationAttempts)}::bigint[])
       and round_row.organization_id = ${scope.organizationId}`;
}

/** 범위 하나·build 하나의 낙찰 회차를 잇는 join 꼴이다. mart 줄이 이미 12달까지만이라 기간 아래 끝은 고른 기간 경계로만 자른다. */
function awardedRows(buildId: bigint, scope: AwardPointsScope, organizationAttempts: readonly bigint[]): SQL {
  return sql`
    mart.eligibility_round round_row
      on round_row.build_id = ${buildId}
       and ${scopePredicate(scope, organizationAttempts)}
       and round_row.result = 'awarded'
       and round_row.above_floor_pp is not null`;
}

/**
 * 기간의 날짜 경계와 그 날짜가 KST에서 시작·끝나는 시각이다. 술어는 시각으로 건다 — `opened_at`을 KST 날짜로 바꿔 비교하면 지역 색인
 * `(build_id, eligibility_area_code_value_id, opened_at desc)`의 범위 스캔이 깨진다(kst-day.ts와 같은 이유).
 */
export function boundsCte(buildId: bigint): SQL {
  return sql`
    dates as (
      select ((build.as_of at time zone 'Asia/Seoul')::date - interval '12 months')::date + 1 as from_12m,
             ((build.as_of at time zone 'Asia/Seoul')::date - interval '6 months')::date + 1 as from_6m,
             (build.as_of at time zone 'Asia/Seoul')::date as through
        from mart.build build
       where build.build_id = ${buildId}
    ),
    bounds as (
      select dates.*,
             dates.from_12m::timestamp at time zone 'Asia/Seoul' as from_12m_at,
             dates.from_6m::timestamp at time zone 'Asia/Seoul' as from_6m_at,
             (dates.through + 1)::timestamp at time zone 'Asia/Seoul' as through_end_at
        from dates
    )`;
}

export function inPeriod(period: AwardPointPeriod): SQL {
  const from = period === "12m" ? sql`bounds.from_12m_at` : sql`bounds.from_6m_at`;
  return sql`round_row.opened_at >= ${from} and round_row.opened_at < bounds.through_end_at`;
}

export function awardPointCountsQuery(buildId: bigint, query: AwardPointsQuery, organizationAttempts: readonly bigint[] = []): SQL {
  const floorNow = floorRatePredicate(query, query.floorRate?.applied ?? false);
  const baseNow = baseAmountPredicate(query, query.baseAmount?.applied ?? false);
  const floorFlipped = floorRatePredicate(query, !(query.floorRate?.applied ?? true));
  const baseFlipped = baseAmountPredicate(query, !(query.baseAmount?.applied ?? true));
  const chosen = inPeriod(query.period);
  return sql`
    with ${boundsCte(buildId)}
    select to_char(bounds.from_12m, 'YYYY-MM-DD') as from_12m,
           to_char(bounds.from_6m, 'YYYY-MM-DD') as from_6m,
           to_char(bounds.through, 'YYYY-MM-DD') as through,
           count(distinct round_row.auction_attempt_id) filter (where ${inPeriod("12m")} and ${floorNow} and ${baseNow}) as count_12m,
           count(distinct round_row.auction_attempt_id) filter (where ${inPeriod("6m")} and ${floorNow} and ${baseNow}) as count_6m,
           count(distinct round_row.auction_attempt_id) filter (where ${chosen} and ${floorFlipped} and ${baseNow}) as floor_rate_toggled,
           count(distinct round_row.auction_attempt_id) filter (where ${chosen} and ${floorNow} and ${baseFlipped}) as base_amount_toggled
      from bounds
      left join ${awardedRows(buildId, query.scope, organizationAttempts)}
       and ${inPeriod("12m")}
     group by bounds.from_12m, bounds.from_6m, bounds.through`;
}

export function awardPointsQuery(buildId: bigint, query: AwardPointsQuery, organizationAttempts: readonly bigint[] = []): SQL {
  // 한 회차의 지역 줄들은 이 열들이 모두 같다. `distinct on`으로 회차마다 한 점만 남긴다(지역 범위에서는 이미 하나다).
  return sql`
    with ${boundsCte(buildId)}
    select distinct on (round_row.opened_at, round_row.auction_attempt_id)
           round_row.auction_attempt_id, round_row.organization_id,
           to_char(round_row.opened_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as opened_at,
           round_row.above_floor_pp::text as above_floor_pp,
           round_row.base_amount::text as base_amount, round_row.currency,
           round_row.floor_rate::text as floor_rate
      from bounds
      join ${awardedRows(buildId, query.scope, organizationAttempts)}
       and ${inPeriod(query.period)}
       and ${floorRatePredicate(query, query.floorRate?.applied ?? false)}
       and ${baseAmountPredicate(query, query.baseAmount?.applied ?? false)}
     order by round_row.opened_at desc, round_row.auction_attempt_id desc
     limit ${query.limit}`;
}

function pointOf(row: PointRow): AwardPointRecord {
  return {
    auctionAttemptId: bigintValue(row.auction_attempt_id),
    organizationId: bigintValue(row.organization_id),
    openedAt: instantOf(row.opened_at),
    aboveFloorPp: percentagePointDifference(row.above_floor_pp),
    // 금액 열이 있으면 통화가 있다(표의 check). 통화 없는 금액을 만들지 않는다.
    baseAmount: row.base_amount === null || row.currency === null ? null : moneyValue(row.base_amount, row.currency, true),
    floorRate: bidRateValue(row.floor_rate),
  };
}

const count = (value: string | number): number => Number(value);

export class DrizzleAwardPointsReader implements AwardPointsReader {
  constructor(private readonly database: AuctionReadDatabase) {}

  async read(query: AwardPointsQuery): Promise<AwardPointsRead> {
    if (!await this.scopeExists(query.scope)) return { kind: "scope-not-found" };
    const lineage = await readActiveMartBuildLineage(this.database, ELIGIBILITY_ROUND);
    if (lineage === null) return { kind: "no-build" };
    const attempts = query.scope.kind === "organization"
      ? await this.organizationAttempts(lineage.buildId, query.scope.organizationId)
      : [];
    const [summary] = await rowsOf<BoundsRow>(this.database, awardPointCountsQuery(lineage.buildId, query, attempts));
    // 활성 build 행이 계보 읽기 뒤에 사라졌다(회수). 다른 build의 점을 섞지 않고 아직 없는 상태로 낸다.
    if (summary === undefined) return { kind: "no-build" };
    const points = await rowsOf<PointRow>(this.database, awardPointsQuery(lineage.buildId, query, attempts));
    const bounds = (from: string): AwardPointPeriodBounds => ({ fromKst: kstDate(from), throughKst: kstDate(summary.through) });
    const counts: AwardPointCounts = {
      periods: { "12m": count(summary.count_12m), "6m": count(summary.count_6m) },
      floorRateToggled: query.floorRate === null ? null : count(summary.floor_rate_toggled),
      baseAmountToggled: query.baseAmount === null ? null : count(summary.base_amount_toggled),
    };
    return { kind: "read", lineage, bounds: { "12m": bounds(summary.from_12m), "6m": bounds(summary.from_6m) }, points: points.map(pointOf), counts };
  }

  private async scopeExists(scope: AwardPointsScope): Promise<boolean> {
    const [row] = await rowsOf<{ found: boolean }>(this.database, scope.kind === "area"
      ? sql`
        select exists (
          select 1 from core.code_value value
            join core.code_scheme scheme on scheme.code_scheme_id = value.code_scheme_id
           where value.code_value_id = ${scope.areaCodeValueId}
             and scheme.namespace = ${CODE_SCHEME_NAMES.eligibilityArea}
        ) as found`
      : sql`select exists (select 1 from core.organization where organization_id = ${scope.organizationId}) as found`);
    return row?.found === true;
  }

  /**
   * 기관의 회차 번호다. 회차 요약 활성 build의 기관 색인으로 고르고, 이 mart 줄이 12달까지만이라 이 build 기준 시각에서 13달 전보다 앞선 회차는
   * 묻지 않는다(경계 하루 차이를 넉넉히 덮는 여유). 회차 요약이 아직 없으면 빈 목록이고 점도 없다.
   */
  private async organizationAttempts(buildId: bigint, organizationId: bigint): Promise<readonly bigint[]> {
    const rows = await rowsOf<{ auction_attempt_id: string | bigint }>(this.database, sql`
      select candidate.auction_attempt_id
        from mart.org_round_summary candidate
       where candidate.build_id = ${activeMartBuildId(ORG_ROUND_SUMMARY)}
         and candidate.organization_id = ${organizationId}
         and candidate.opened_at >= (select build.as_of from mart.build build where build.build_id = ${buildId}) - interval '13 months'`);
    return rows.map((row) => bigintValue(row.auction_attempt_id));
  }
}
