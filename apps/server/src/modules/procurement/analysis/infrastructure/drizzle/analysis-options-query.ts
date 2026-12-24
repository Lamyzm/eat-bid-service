/**
 * @module 책임: 분석 조건 막대의 판 셋(지역·품목·기관) 건수를 세는 SQL을 소유한다.
 *
 * 지역·품목 건수는 **그 축 하나만 푼 집합**에서 센다. 축을 푼다는 것은 그 조건을 `전체`로 바꿔 같은 술어 생성기에 다시 넣는
 * 것이고, 그래서 "이것으로 바꾸면 몇 건이 되나"라는 약속이 술어 한 벌에서 나온다(EAT-241). 기관은 걸린 조건 그대로 센다 — 고른
 * 조건의 회차가 있는 기관만 겹쳐 찍을 수 있다.
 */
import { sql, type SQL } from "drizzle-orm";
import { CODE_SCHEME_NAMES } from "@eatbid/contracts";
import type { AnalysisCohortQuery } from "../../../application/analysis-time-series-reader";
import { analysisBasePredicate, analysisComparisonPredicate } from "../../../infrastructure/drizzle/analysis-time-series-query";
import { organizationLabelSql } from "../../../infrastructure/drizzle/organization-label-sql";
import { roundItemRows } from "../../../shared/item-reading/infrastructure/drizzle/item-reading-sql";
import type { AnalysisOrganizationOptionsQuery } from "../../application/analysis-option-reader";

/** 지역 축을 푼다. 비교 지역을 전국으로 되돌린 질의가 곧 "지역을 안 건 집합"이다. */
function withoutRegionAxis(query: AnalysisCohortQuery): AnalysisCohortQuery {
  return { ...query, comparisonScope: { kind: "national" } };
}

/** 품목 축을 푼다. 조건을 `전체`로 바꾸는 것이 곧 그 축을 안 건 집합이다. 읽어 낸 품목도 볼지는 축이 아니라 어느 품목 줄을 셀지라 그대로 둔다. */
function withoutItemAxis(query: AnalysisCohortQuery): AnalysisCohortQuery {
  return { ...query, itemFilter: { kind: "all", withReadings: query.itemFilter.withReadings } };
}

/**
 * 시도 목록이다. **사전이 기준이고 건수는 붙이는 값이다.**
 *
 * 회차에서 목록을 뽑으면 지금 조건에 맞는 회차가 없는 시도가 목록에서 사라진다. 그러면 사용자는 그
 * 지역이 애초에 없는 것인지 조건 때문에 빠진 것인지 알 수 없고, "여기는 이 조건으로 0건이니 하한율을
 * 풀어야겠다"는 판단의 재료도 사라진다(시안 `h-conditions`가 0건 시군구를 회색으로 세워 두는 이유).
 * 그래서 `core`의 공고지역 코드를 왼쪽에 두고 건수를 왼쪽 조인으로 얹는다.
 *
 * 건수는 지역 축만 푼 집합에서 센다. 지역을 안 건 집합이라야 "이 지역으로 바꾸면 몇 건"이 된다.
 *
 * 순서는 소스의 코드 순이다. 전부 세우는 목록이라 건수 순으로 두면 조건을 바꿀 때마다 같은 지역의
 * 자리가 옮겨 다니고, 사용자는 방금 본 곳을 다시 찾아야 한다(오늘 화면이 같은 이유로 코드 순이다).
 */
export function analysisSidoCountSql(query: AnalysisCohortQuery): SQL {
  const released = withoutRegionAxis(query);
  return sql`
    with ${regionLabelJoin()},
    cohort as (
      select summary.region_sido_code_value_id as code_value_id, count(*) as row_count
        from mart.org_round_summary summary
       where ${analysisBasePredicate(released)}
       group by 1
    )
    select region.code_value_id, region.code, region.label,
           coalesce(cohort.row_count, 0) as row_count
      from region_label region
      left join cohort on cohort.code_value_id = region.code_value_id
     where region.scheme = ${CODE_SCHEME_NAMES.auctionLocationSido}
       -- 소스가 그만 쓴다고 말한 코드는 이 조건에 회차가 있을 때만 남긴다. 오늘 화면과 같은 규칙이다.
       and (region.active or coalesce(cohort.row_count, 0) > 0)
     order by region.code`;
}

/** 지역 축을 푼 집합에서 공고지역을 번역하지 못한 회차 수다. 어느 지역에도 들지 않으므로 따로 센다. */
export function analysisRegionUnobservedSql(query: AnalysisCohortQuery): SQL {
  const released = withoutRegionAxis(query);
  return sql`
    select count(*) as row_count
      from mart.org_round_summary summary
     where ${analysisBasePredicate(released)}
       and summary.region_sido_code_value_id is null`;
}

/**
 * 고른 시도 안의 시군구다. 시도를 안 골랐으면 부르지 않는다 — 전국 시군구 201개를 한 번에 세우지
 * 않는다. 부모 관계는 소스가 스스로 말한 `code_mapping`의 `parent`이며 코드 숫자로 지어내지 않는다.
 *
 * 여기도 사전이 기준이라 0건인 시군구가 목록에 남는다.
 */
export function analysisSigunguCountSql(query: AnalysisCohortQuery, sido: bigint): SQL {
  const released = withoutRegionAxis(query);
  return sql`
    with ${regionLabelJoin()},
    cohort as (
      select summary.region_sigungu_code_value_id as code_value_id, count(*) as row_count
        from mart.org_round_summary summary
       where ${analysisBasePredicate(released)}
         and summary.region_sigungu_code_value_id is not null
       group by 1
    )
    select region.code_value_id, region.code, region.label,
           coalesce(cohort.row_count, 0) as row_count
      from region_label region
      join core.code_mapping parent
        on parent.from_code_value_id = region.code_value_id and parent.relation = 'parent'
      left join cohort on cohort.code_value_id = region.code_value_id
     where region.scheme = ${CODE_SCHEME_NAMES.auctionLocationSigungu}
       and parent.to_code_value_id = ${sido}::bigint
       and (region.active or coalesce(cohort.row_count, 0) > 0)
     order by region.code`;
}

/**
 * 품목 원자별 건수와 `품목 미확인` 수, 그리고 `전체 품목` 수다. 한 회차가 원자 여럿을 가지므로 원자별 합은 전체보다 클 수 있다.
 * 미확인은 다리 행이 하나도 없는 회차이며 `null` 원자 한 행으로 함께 온다.
 *
 * 전체는 같은 문장의 빈 묶음(`grouping sets`의 `()`)에서 회차를 겹치지 않게 센다. 문장을 따로 두면 두 문장 사이에 활성 build가
 * 바뀔 수 있고, 그러면 `전체 품목`이 원자별 건수와 다른 build를 센다. 빈 묶음 행도 원자가 null이라 `grouping()`으로 미확인 행과
 * 구분한다. 원자별 묶음에서는 한 회차가 한 원자를 한 번만 가지므로(다리표 PK) `count(*)`가 회차 수다.
 */
export function analysisItemCountSql(query: AnalysisCohortQuery): SQL {
  const released = withoutItemAxis(query);
  return sql`
    select atom.code as item_code,
           grouping(atom.code) as total_row,
           count(*) as row_count,
           count(distinct summary.auction_attempt_id) as attempt_count
      from mart.org_round_summary summary
      left join lateral (
        select value.code
          from ${roundItemRows(released.itemFilter.withReadings, sql`summary`)} bridge
          join core.code_value value on value.code_value_id = bridge.item_code_value_id
          join core.code_scheme scheme on scheme.code_scheme_id = value.code_scheme_id
         where bridge.build_id = summary.build_id
           and bridge.auction_attempt_id = summary.auction_attempt_id
           and scheme.namespace = ${CODE_SCHEME_NAMES.auctionItem}
      ) atom on true
     where ${analysisBasePredicate(released)} ${analysisComparisonPredicate(released)}
     group by grouping sets ((atom.code), ())`;
}

/**
 * 고른 비교 지역 안에서 회차가 있는 기관이다. 검색어는 `strpos`로 판정한다 — 사용자 입력에 `like`
 * 메타문자를 열지 않는다(오늘 화면의 검색과 같은 규칙).
 *
 * 지역은 그 기관의 **가장 최근 회차**에서 관측한 시군구다. 한 기관의 회차가 여러 시군구에 걸릴 수 있어
 * 하나를 고를 수밖에 없고, 고른 근거를 최근성으로 못박는다. 상한보다 한 줄 더 읽어 잘렸는지를 안다.
 */
export function analysisOrganizationOptionSql(query: AnalysisOrganizationOptionsQuery): SQL {
  // 이름은 기관별로 한 번만 고른다. 회차 행마다 라벨을 찾으면 같은 기관의 같은 조회를 회차 수만큼 반복한다.
  const search = query.organizationQuery === null
    ? sql``
    : sql`where strpos(named.organization_name, ${query.organizationQuery}) > 0`;
  return sql`
    with ${regionLabelJoin()},
    grouped as (
      select summary.organization_id as organization_id,
             count(*) as row_count,
             (array_agg(summary.region_sigungu_code_value_id
                        order by summary.opened_at desc nulls last))[1] as region_code_value_id,
             (array_agg(region.code order by summary.opened_at desc nulls last))[1] as region_code,
             (array_agg(region.label order by summary.opened_at desc nulls last))[1] as region_label
        from mart.org_round_summary summary
        join core.organization organization on organization.organization_id = summary.organization_id
        left join region_label region on region.code_value_id = summary.region_sigungu_code_value_id
       where ${analysisBasePredicate(query)} ${analysisComparisonPredicate(query)}
       group by 1
    ),
    -- 이름은 보여 줄 줄에만 붙인다. 검색어가 없으면 건수 순 상위만 나가므로 그 순위 안(같은 건수 포함)만
    -- 이름을 찾는다 — 전국 6,326 기관 전부에 이름을 붙이면 한 번에 2초다(2026-09-27 운영 실측). 검색어가 있으면
    -- 이름으로 걸러야 하므로 전부 붙인다. 같은 건수는 이름 순이라 경계의 같은 건수 기관까지 함께 이름을 붙인다.
    ranked as (
      select grouped.*, rank() over (order by grouped.row_count desc) as count_rank
        from grouped
    ),
    named as (
      select ranked.*, ${organizationLabelSql(sql`ranked.organization_id`)} as organization_name
        from ranked
       where ${query.organizationQuery === null ? sql`ranked.count_rank <= ${query.organizationLimit + 1}` : sql`true`}
    )
    select named.organization_id, named.organization_name, named.row_count,
           named.region_code_value_id, named.region_code, named.region_label
      from named
     ${search}
     order by named.row_count desc, named.organization_name
     limit ${query.organizationLimit + 1}`;
}

/**
 * 고른 비교 지역의 이름과 부모 시도다. 부모는 소스가 스스로 말한 상하 관계(`code_mapping`의 `parent`)로
 * 읽는다 — 행정안전부 대조와 다른 관계이며, 우리가 코드 숫자로 지어내지 않는다(ADR 0035, EAT-187).
 */
export function analysisSelectedRegionSql(scheme: string, codeValueId: bigint): SQL {
  return sql`
    with ${regionLabelJoin()}
    select region.code_value_id, region.code, region.label,
           (select mapping.to_code_value_id
              from core.code_mapping mapping
             where mapping.from_code_value_id = region.code_value_id
               and mapping.relation = 'parent'
             limit 1) as parent_code_value_id
      from region_label region
      join core.code_value value on value.code_value_id = region.code_value_id
      join core.code_scheme scheme on scheme.code_scheme_id = value.code_scheme_id
     where region.code_value_id = ${codeValueId}::bigint
       and scheme.namespace = ${scheme}`;
}

/**
 * 지역 라벨은 최신 관측 하나다. 목록·요약이 쓰는 규칙과 같아야 조건 막대의 이름과 그림의 이름이
 * 갈리지 않는다. 라벨이 없는 코드도 남긴다 — 코드목록 수집이 안 돈 DB에서 항목이 사라지면 그 지역의
 * 회차가 조건에서 보이지 않는다(AGENTS 3).
 */
function regionLabelJoin(): SQL {
  return sql`
    region_label as (
      select code.code_value_id,
             code.code,
             code.active,
             scheme.namespace as scheme,
             (select observation.label
                from core.code_label_observation observation
               where observation.code_value_id = code.code_value_id
               order by observation.observed_at desc, observation.code_label_observation_id desc
               limit 1) as label
        from core.code_value code
        join core.code_scheme scheme on scheme.code_scheme_id = code.code_scheme_id
       where scheme.namespace in (
         ${CODE_SCHEME_NAMES.auctionLocationSido}, ${CODE_SCHEME_NAMES.auctionLocationSigungu}
       )
    )`;
}
