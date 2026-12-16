/**
 * @module 책임: 머리 찾기(#938)의 SQL 셋 — 활성 회차 요약 build id, 그 build의 기관 목록, 공고번호 부분일치 — 을 소유한다.
 */
import { sql, type SQL } from "drizzle-orm";

import { UTC_INSTANT_FORMAT } from "../../../account/infrastructure/drizzle/account-sql";
import { activeMartBuildId, ORG_ROUND_SUMMARY } from "./drizzle-mart-build-reader";
import { OPEN_AUCTION_SNAPSHOT, openScopePredicate } from "./open-auction-queries";
import { organizationLabelSql } from "./organization-label-sql";

function instantText(column: SQL): SQL {
  return sql`to_char(${column} at time zone 'utc', ${UTC_INSTANT_FORMAT})`;
}

/** 코드 하나의 가장 나중 관측 라벨이다(`code_label_observation_value_observed_idx` 한 줄). */
function codeLabelSql(codeValueId: SQL): SQL {
  return sql`(select observation.label
                from core.code_label_observation observation
               where observation.code_value_id = ${codeValueId}
               order by observation.observed_at desc, observation.code_label_observation_id desc
               limit 1)`;
}

export function activeDirectoryBuildQuery(): SQL {
  return sql`select build.build_id::text as build_id
               from mart.build build
              where build.mart_name = ${ORG_ROUND_SUMMARY} and build.status = 'active'`;
}

/**
 * build 하나에 공고가 있는 기관마다 이름과 가장 최근 공고의 공고지역(시군구)이다. 이름은 학교 상세와 같은 라벨 규칙(`organizationLabelSql`)이라
 * 찾기 칸과 상세가 같은 학교를 같은 이름으로 부른다. 이름이 관측되지 않은 기관은 찾을 수 없어 뺀다.
 *
 * 기관(약 1만 곳)마다 `(build_id, organization_id, announced_at desc)` 색인의 첫 줄 하나를 짚는다. build의 회차 요약 전부(약 200만 줄)를
 * `distinct on`으로 훑으면 요청 성능 기준(ADR 0125 list)을 스무 배 넘는다.
 */
export function organizationDirectoryQuery(buildId: bigint): SQL {
  return sql`
    with latest as (
      select organization.organization_id, picked.region_sigungu_code_value_id, picked.announced_at
        from core.organization organization
        cross join lateral (
          select summary.region_sigungu_code_value_id, summary.announced_at
            from mart.org_round_summary summary
           where summary.build_id = ${buildId}
             and summary.organization_id = organization.organization_id
           order by summary.announced_at desc nulls last, summary.auction_attempt_id desc nulls last
           limit 1) picked
    ), named as (
      select latest.*, ${organizationLabelSql(sql`latest.organization_id`)} as name
        from latest
    )
    select named.organization_id::text as organization_id,
           named.name,
           ${instantText(sql`named.announced_at`)} as last_announced_at,
           area.code_value_id::text as area_code_value_id,
           area.code as area_code,
           scheme.namespace as area_scheme,
           ${codeLabelSql(sql`area.code_value_id`)} as area_label
      from named
      left join core.code_value area on area.code_value_id = named.region_sigungu_code_value_id
      left join core.code_scheme scheme on scheme.code_scheme_id = area.code_scheme_id
     where named.name is not null`;
}

/**
 * 열린 공고의 공고번호 부분일치다. 활성 오늘 목록 build 하나(수백 건)에서만 찾는다 — 사장님이 eaT 화면에서 옮겨 적는 번호는 넣을 공고의 것이다.
 * 지난 공고까지 찾으려면 개정본 표(약 370만 줄)에 번호 색인이 먼저다(#938 범위 밖). 목록과 같은 열림 판정(`openScopePredicate`)을 쓰고
 * 공고마다 가장 나중 관측 한 줄을 고른다. `fragment`는 use case가 `E`·숫자·`-`만 통과시킨 값이라 LIKE 특수 글자가 없다.
 */
export function openAuctionsByBidNumberQuery(fragment: string, asOf: string, limit: number): SQL {
  return sql`
    with snapshot as (
      select distinct on (snapshot.auction_attempt_id)
             snapshot.auction_attempt_id, snapshot.display_bid_no, snapshot.title, snapshot.organization_label,
             snapshot.closes_at, snapshot.opens_at, snapshot.announced_at, snapshot.source_status_label
        from mart.open_auction_snapshot snapshot
       where snapshot.build_id = ${activeMartBuildId(OPEN_AUCTION_SNAPSHOT)}
       order by snapshot.auction_attempt_id, snapshot.observed_at desc
    )
    select snapshot.auction_attempt_id::text as auction_attempt_id,
           snapshot.display_bid_no,
           snapshot.title,
           snapshot.organization_label as organization_name,
           ${instantText(sql`snapshot.closes_at`)} as deadline_at,
           ${instantText(sql`snapshot.opens_at`)} as opened_at
      from snapshot
     where snapshot.display_bid_no like ${`%${fragment}%`}
       and ${openScopePredicate(sql`snapshot`, asOf)}
     order by snapshot.closes_at asc nulls last, snapshot.auction_attempt_id desc
     limit ${limit}`;
}
