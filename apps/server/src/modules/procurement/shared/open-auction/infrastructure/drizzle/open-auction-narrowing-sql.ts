/**
 * @module 책임: 넣을 공고 펼침판이 열린 공고 목록·요약·facet에 더한 거름 술어 — 하한율, 게시 종류(재입찰·변경공고), 마감 시, 참가제한지역 미관측
 * 제외, 계정 자리 지역, 낱말로 나눠 찾기 — 와, 물은 줄에 붙이는 개찰 예정 시각·eaT 공고 id 조인을 소유한다(#1246·#1446).
 *
 * 목록(`openRowsCte`)·요약·facet이 같은 술어를 써야 칩의 수와 그 칩을 눌렀을 때의 목록 수가 같다. 목록 CTE를 넣을 공고(bid-board)도 쓰므로 한
 * 기능 폴더가 아니라 `shared/open-auction`에 둔다(ADR 0131 결정 4). 옛 술어(`searchPredicate` 등)는 다섯 화면이 함께 쓰므로 고치지 않는다.
 */
import { ANNOUNCEMENT_AMENDED_CODE, ANNOUNCEMENT_REBID_CODE, CODE_SCHEME_NAMES } from "@eatbid/contracts";
import { sql, type SQL } from "drizzle-orm";

import { ELIGIBILITY_AREA_ROLE } from "../../../../../../platform/database/eligibility-area-role";
import { bigintArrayLiteral, textArrayLiteral } from "../../../../../../platform/database/sql-values";
import type { AnnouncementChangeKindFilter, OpenAuctionFloorRateFilter } from "../../../../application/open-auction-reader";
import { KST_TIME_ZONE } from "../../../../domain/kst-month";

/** 하한율 거름 값을 mart `floor_rate`(numeric(6,3))와 견줄 글로 옮긴다. */
export function floorRateFilterValues(filter: OpenAuctionFloorRateFilter | null | undefined): readonly string[] | null {
  return filter === null || filter === undefined ? null : [`${filter}.000`];
}

/**
 * 하한율 술어다. 값이 없으면 거르지 않는다. 하한율을 관측하지 못한 행은 어느 하한율을 골라도 남긴다 — 모르는 것을 다른 하한율이라 단정하지
 * 않는다(AGENTS 3). 목록·요약·facet이 이 하나를 써서 칩 수와 목록 수가 같은 행을 센다.
 */
export function floorRatePredicate(alias: SQL, values: readonly string[] | null): SQL {
  const literal = values === null ? null : textArrayLiteral(values);
  return sql`(${literal}::text is null or ${alias}.floor_rate is null or ${alias}.floor_rate = any(${literal}::numeric[]))`;
}

const CHANGE_KIND_CODE: Readonly<Record<AnnouncementChangeKindFilter, string>> = {
  rebid: ANNOUNCEMENT_REBID_CODE,
  amended: ANNOUNCEMENT_AMENDED_CODE,
};

/**
 * 게시 종류 술어다. 코드 체계 이름과 코드로 닫는다 — 라벨(`재입찰`)로 판정하지 않는다(AGENTS 2). 게시 종류를 관측하지 못한 행은 어느 거름에도
 * 걸리지 않는다. `alias`는 `announcement_change_kind_code_value_id`를 가진 CTE 이름이다.
 */
export function changeKindPredicate(alias: SQL, filter: AnnouncementChangeKindFilter | null | undefined): SQL {
  if (filter === null || filter === undefined) return sql`true`;
  return changeKindIs(alias, CHANGE_KIND_CODE[filter]);
}

/** 이 행의 게시 종류가 그 코드인가다. facet이 두 갈래를 한 번에 세려고 따로 쓴다. */
export function changeKindIs(alias: SQL, code: string): SQL {
  return sql`exists (
    select 1
      from core.code_value kind
      join core.code_scheme kind_scheme on kind_scheme.code_scheme_id = kind.code_scheme_id
     where kind.code_value_id = ${alias}.announcement_change_kind_code_value_id
       and kind_scheme.namespace = ${CODE_SCHEME_NAMES.announcementChangeKind}
       and kind.code = ${code}::text
  )`;
}

export const REBID_CODE = ANNOUNCEMENT_REBID_CODE;
export const AMENDED_CODE = ANNOUNCEMENT_AMENDED_CODE;

/** 마감 시각의 KST 시(0~23)다. 마감 미관측 행은 null이라 시 거름에 걸리지 않는다. */
export function closesHourExpression(alias: SQL): SQL {
  return sql`extract(hour from (${alias}.closes_at at time zone ${KST_TIME_ZONE}))::int`;
}

/** 마감 시 술어다. 계약이 날짜(`closesOn`)와 함께만 받으므로 날짜 술어와 함께 걸린다. */
export function closesHourPredicate(alias: SQL, hour: number | null | undefined): SQL {
  if (hour === null || hour === undefined) return sql`true`;
  return sql`(${alias}.closes_at is not null and ${closesHourExpression(alias)} = ${hour}::int)`;
}

/**
 * 낱말로 나눠 찾기다. 빈칸으로 나눈 낱말이 **모두** 제목·기관 이름·공고번호 가운데 어딘가에 들어 있어야 맞는다. 낱말마다 술어는 옛 찾기와 같은
 * `strpos`라 사용자 입력에 `like` 메타문자를 열지 않는다. 낱말이 없으면(빈칸만) 옛 찾기와 같다 — 계약이 빈 검색어를 막는다.
 */
export function wordSearchPredicate(alias: SQL, text: string): SQL {
  const words = text.split(/\s+/u).filter((word) => word.length > 0);
  if (words.length === 0) return sql`true`;
  return sql`(select bool_and(strpos(coalesce(${alias}.title, ''), word) > 0
                             or strpos(coalesce(${alias}.organization_label, ''), word) > 0
                             or strpos(coalesce(${alias}.display_bid_no, ''), word) > 0)
                from unnest(${textArrayLiteral(words)}::text[]) as word)`;
}

/**
 * 참가제한지역 거름이다. 기본은 고른 지역이 잡은 행과 지역을 관측하지 못한 행이고(ADR 0048 결정 3), `excludeUnknown`이면 잡은 행만이다
 * (2026-12-23 갱신). 거름이 없으면(`active` 거짓) 아무 일도 하지 않는다. `alias`는 판정 열 둘을 가진 CTE 이름이다.
 */
export function eligibilityFilterPredicate(alias: SQL, active: boolean, excludeUnknown: boolean): SQL {
  if (!active) return sql`true`;
  return excludeUnknown
    ? sql`${alias}.eligibility_matched`
    : sql`(${alias}.eligibility_matched or not ${alias}.eligibility_observed)`;
}

/**
 * 계정이 값을 받는 자리에 열린 공고만 남기는 술어다(ADR 0156 결정 8). 화면의 지역 고르기와 달리 어느 칩이나 배지를 눌러도 풀리지 않으므로 목록·요약·facet이
 * 모두 열림 판정과 같은 자리에 건다. 겹침을 배열로 보는 까닭은 고른 지역의 판정(`eligibilityMatchedExpression`)과 같다.
 */
export function seatAreaPredicate(revisionColumn: SQL, codeValueIds: readonly bigint[] | null | undefined): SQL {
  if (codeValueIds === null || codeValueIds === undefined) return sql`true`;
  return sql`(array(
      select link.code_value_id from core.auction_revision_code_value link
       where link.auction_revision_id = ${revisionColumn}
         and link.role = ${ELIGIBILITY_AREA_ROLE}
    ) && ${bigintArrayLiteral(codeValueIds)}::bigint[])`;
}

/**
 * 개찰 예정 시각 조인이다. 줄의 공고 조건 개정본이 관측한 개찰 일시(`core.auction_revision.opened_at`, eaT `OPNG_DT`)를 PK로 붙인다. 스냅샷의
 * `opens_at` 열은 빌더가 채우지 않아 읽지 않는다. 묻지 않은 요청은 조인하지 않고 null을 싣는다.
 */
export function opensAtJoin(revisionColumn: SQL, wanted: boolean): { readonly column: SQL; readonly join: SQL } {
  if (!wanted) return { column: sql`null::timestamptz`, join: sql`` };
  return {
    column: sql`opening_revision.opened_at`,
    join: sql`left join core.auction_revision opening_revision on opening_revision.auction_revision_id = ${revisionColumn}`,
  };
}

/**
 * eaT 공고 id 조인이다. 스냅샷에는 id가 없어 `core.auction_attempt`를 PK로 붙인다. 스냅샷의 공고 열이 그 표를 가리키는 not null 외래 키라 안쪽
 * 조인이어도 줄이 빠지지 않는다. 묻지 않은 요청은 조인하지 않고 null을 싣는다.
 */
export function externalBidIdJoin(attemptColumn: SQL, wanted: boolean): { readonly column: SQL; readonly join: SQL } {
  if (!wanted) return { column: sql`null::text`, join: sql`` };
  return {
    column: sql`listed_attempt.external_bid_id`,
    join: sql`join core.auction_attempt listed_attempt on listed_attempt.auction_attempt_id = ${attemptColumn}`,
  };
}
