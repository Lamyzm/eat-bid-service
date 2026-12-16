/**
 * @module 책임: 머리 찾기(#938)의 SQL 셋 — 활성 회차 요약 build id, 그 build의 기관 목록, 공고번호 부분일치 — 을 소유한다.
 */
import { sql, type SQL } from "drizzle-orm";

import { UTC_INSTANT_FORMAT } from "../../../account/infrastructure/drizzle/account-sql";
import { latestRevisionOrder } from "../../../../platform/database/latest-revision-order";
import { ORG_ROUND_SUMMARY } from "./drizzle-mart-build-reader";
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
 */
export function organizationDirectoryQuery(buildId: bigint): SQL {
  return sql`
    with latest as (
      select distinct on (summary.organization_id)
             summary.organization_id, summary.region_sigungu_code_value_id, summary.announced_at
        from mart.org_round_summary summary
       where summary.build_id = ${buildId}
       order by summary.organization_id, summary.announced_at desc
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
 * 공고번호 찾기다. eaT 공고번호의 일련 조각(`E261215-706941-0`의 `706941`)이 같은 개정본을 식 색인(`auction_revision_bid_serial_idx`)으로 짚고,
 * 앞 조각까지 받았으면 그 앞 일치로 더 거른다. 맞은 시도마다 가장 나중 개정본(ADR 0065)으로 줄을 만들고 그 개정본의 번호도 맞는 것만 남긴다 —
 * 정정으로 번호가 바뀐 옛 표기로는 찾지 않는다. `prefix`는 use case가 `E`·숫자·`-`만 통과시킨 값이라 LIKE 특수 글자가 없다.
 */
export function auctionsByBidNumberQuery(lookup: { readonly serial: string; readonly prefix: string | null }, limit: number): SQL {
  const pattern = `${lookup.prefix ?? ""}%`;
  return sql`
    with hits as (
      select distinct revision.auction_attempt_id
        from core.auction_revision revision
       where split_part(revision.display_bid_no, '-', 2) = ${lookup.serial}
         and revision.display_bid_no is not null
         and revision.display_bid_no like ${pattern}
    ), latest as (
      select hits.auction_attempt_id, picked.*
        from hits
        cross join lateral (
          select revision.auction_revision_id, revision.display_bid_no, revision.title,
                 revision.deadline_at, revision.opened_at, revision.announced_at
            from core.auction_revision revision
           where revision.auction_attempt_id = hits.auction_attempt_id
           order by ${latestRevisionOrder("revision")}
           limit 1) picked
       where split_part(picked.display_bid_no, '-', 2) = ${lookup.serial}
         and picked.display_bid_no like ${pattern}
       order by picked.announced_at desc nulls last, hits.auction_attempt_id desc
       limit ${limit}
    )
    select latest.auction_attempt_id::text as auction_attempt_id,
           latest.display_bid_no,
           latest.title,
           (select ${organizationLabelSql(sql`purchaser.organization_id`)}
              from core.auction_organization purchaser
             where purchaser.auction_revision_id = latest.auction_revision_id and purchaser.role = 'purchaser'
             limit 1) as organization_name,
           ${instantText(sql`latest.deadline_at`)} as deadline_at,
           ${instantText(sql`latest.opened_at`)} as opened_at
      from latest
     order by latest.announced_at desc nulls last, latest.auction_attempt_id desc`;
}
