/**
 * @module 책임: eaT 참가제한지역으로 공고를 거르고 그 코드를 시도 묶음으로 읽는 SQL 조각을 한 곳에서
 * 소유한다.
 *
 * 규칙이 두 곳에 살면 목록이 세는 수와 저장 전 미리보기가 보여 주는 수가 조용히 갈라진다. 목록 필터·
 * 표본 수·미리보기 세 조회가 모두 여기서 나온 같은 CTE를 쓴다.
 */
import { CODE_SCHEME_NAMES } from "@eatbid/contracts";
import { sql, type SQL } from "drizzle-orm";

import { bigintArrayLiteral } from "../../../../platform/database/sql-values";

/**
 * `core.auction_revision_code_value.role` 중 참가제한지역 축의 값이다. 같은 표에 공고지역
 * (`location_sido`·`location_sigungu`)도 함께 살기 때문에 role을 걸지 않으면 두 체계가 한 질의에서
 * 섞인다(AGENTS 6).
 */
export const ELIGIBILITY_AREA_ROLE = "eligibility_area";

/** 시도 지도 도형 체계다. `packages/db` 시드 `SIDO_SHAPE_SCHEME`과 같은 글이다(ADR 0121 결정 3). */
export const SIDO_SHAPE_SCHEME = "svg-maps:south-korea-sido";

/**
 * 참가제한지역 시도 `전체` 코드마다 지도 도형 키를 한 번 모아 붙이는 CTE다(`from_code_value_id`, `shape_keys`). 대응은 `core.code_mapping`의 검토된
 * 줄만 쓰고 여기서 지어내지 않는다(ADR 0121 결정 3, AGENTS 6). 부분질의로 시도마다 찾지 않는 까닭은 지역 코드마다 매핑 표를 훑는 계획으로 읽혀
 * 추정 행이 부푼 적이 있어서다(#1012). 지역 목록과 넣을 공고 칩 수가 같은 대응을 쓴다.
 */
export function sidoShapeKeysCte(name: string, asOf: string): SQL {
  return sql`
    ${sql.identifier(name)} as (
      select mapping.from_code_value_id, json_agg(shape.code order by shape.code) as shape_keys
        from core.code_mapping mapping
        join core.code_value shape on shape.code_value_id = mapping.to_code_value_id
        join core.code_scheme shape_scheme on shape_scheme.code_scheme_id = shape.code_scheme_id
       where shape_scheme.namespace = ${SIDO_SHAPE_SCHEME}
         and mapping.status = 'reviewed'
         and mapping.relation in ('exact', 'overlaps')
         and (mapping.valid_from is null or mapping.valid_from <= ${asOf}::timestamptz)
         and (mapping.valid_to is null or mapping.valid_to > ${asOf}::timestamptz)
       group by mapping.from_code_value_id
    )
  `;
}

/**
 * 저장된 코드 집합 그대로가 매칭 집합이다. 질의가 코드를 스스로 넓히지 않는다.
 *
 * 계층은 사라지지 않았고 자리가 다르다. `경남/김해시`를 고르면 `경남/전체`가 **선택 시점에** 함께 켜지고
 * 그 사실이 고른 목록에 보이며 사용자가 뺄 수 있다(ADR 0048 결정 2). 여기서 다시 넓히면 사용자가 일부러
 * 뺀 `경남/전체`가 질의에서 되살아나 화면이 보여 준 선택과 실제 결과가 어긋난다. 시안이 "김해시만 두면
 * 오늘 2건, 경남 전체까지 있으면 9건"이라고 적은 것도 같은 뜻이다 — 두 수가 갈리려면 질의가 저장된
 * 집합을 그대로 따라야 한다.
 *
 * 체계를 함께 거는 이유는 `code_value_id`가 체계를 넘나드는 정수라서다. 참가제한지역 아닌 코드가 섞여
 * 들어오면 그것이 규칙 6이 금지하는 체계 혼용이 된다.
 */
export function matchedEligibilityAreaCte(codeValueIds: readonly bigint[]): SQL {
  return sql`
    matched_eligibility_area as (
      select selected.code_value_id
      from core.code_value selected
      join core.code_scheme scheme
        on scheme.code_scheme_id = selected.code_scheme_id
       and scheme.namespace = ${CODE_SCHEME_NAMES.eligibilityArea}
      where selected.code_value_id = any(${bigintArrayLiteral(codeValueIds)}::bigint[])
    )
  `;
}

/** 이 revision이 참가제한지역을 하나라도 관측했는가. 관측 없음은 "제한 없음"이 아니다(AGENTS 3). */
export function eligibilityObservedExpression(revisionColumn: SQL): SQL {
  return sql`exists (
    select 1 from core.auction_revision_code_value link
     where link.auction_revision_id = ${revisionColumn}
       and link.role = ${ELIGIBILITY_AREA_ROLE}
  )`;
}

/**
 * 이 revision의 제한지역이 매칭 집합과 겹치는가.
 *
 * 공고 revision의 지역을 PK로 읽어 매칭 집합(한 번만 셈)과 배열 겹침으로 본다. `exists ... in (select ...)`로 두면 planner가
 * "고른 지역을 가진 모든 개정본"(운영 통계에서 1.3만~12.8만 행)을 지역 색인으로 훑어 맞대는 계획을 골랐다(#1013). 공고 하나의 지역은
 * 몇 줄이라 PK 조회가 훨씬 적게 읽는다. 겹침이 없거나 지역 관측이 없으면 거짓이라 exists와 같다.
 */
export function eligibilityMatchedExpression(revisionColumn: SQL): SQL {
  return sql`(array(
      select link.code_value_id from core.auction_revision_code_value link
       where link.auction_revision_id = ${revisionColumn}
         and link.role = ${ELIGIBILITY_AREA_ROLE}
    ) && array(select code_value_id from matched_eligibility_area))`;
}

/**
 * 이 체계의 코드와 최신 관측 라벨을 한 이름으로 묶는 CTE다. 목록과 선택 화면이 라벨을 서로 다르게
 * 고르면 같은 코드가 두 화면에서 다른 이름으로 불린다.
 *
 * **재사용을 강제하지는 않는다.** PostgreSQL은 한 번만 참조되는 CTE를 inline하므로 목록 질의에서는
 * 행마다 라벨을 다시 찾는다. `materialized`를 붙이지 않는 이유는 그편이 실측에서 이기기 때문이다 —
 * 라벨 조회는 `code_label_observation_value_observed_idx` 위 0.007ms짜리이고 페이지 하나에서 170회
 * 남짓 돈다(복원본 build 212, 101행 페이지). 186행을 미리 펼쳐 index 없는 CTE scan으로 만드는 쪽이
 * 오히려 비싸다. 반복 횟수를 줄이는 자리는 여기가 아니라 lateral을 페이지 행에만 돌리는
 * `open-auction-queries.ts`의 `page_rows`다.
 *
 * `left(code, 2)`는 그 시도의 `전체` 코드를 가리키는 접두사이며 선택 목록만 그것을 읽는다.
 */
export function eligibilityAreaCodeCte(): SQL {
  return sql`
    eligibility_area_code as (
      select code.code_value_id,
             code.code,
             scheme.namespace as scheme,
             left(code.code, 2) as sido_prefix,
             (select observation.label
                from core.code_label_observation observation
               where observation.code_value_id = code.code_value_id
               order by observation.observed_at desc, observation.code_label_observation_id desc
               limit 1) as label
        from core.code_value code
        join core.code_scheme scheme on scheme.code_scheme_id = code.code_scheme_id
       where scheme.namespace = ${CODE_SCHEME_NAMES.eligibilityArea}
    )
  `;
}

/**
 * 시도 `전체` 코드(같은 체계의 `앞 두 자리 + '000'`)마다 한 줄이다. 넣을 공고 facet의 시도 수가 공고를 시도 접두사로 묶고 이 코드로 돌려준다
 * (#1246). `eligibility_area_code` CTE가 `with` 목록에 있어야 한다. 자릿수를 읽는 규칙은 이 파일에 둔다(ADR 0048 결정 2).
 */
export function eligibilitySidoCte(): SQL {
  return sql`
    eligibility_sido as (
      select code.code_value_id, code.code, code.scheme, code.label, code.sido_prefix
        from eligibility_area_code code
       where code.code = code.sido_prefix || '000'
    )
  `;
}

/**
 * 시도 하나를 한 자리로 세는 시도의 접두사다 — 서울, 부산, 대구, 인천, 대전, 울산, 제주, 세종. 2026-12-25의 활성 build로 세면 이 시도를 연 최근 1년
 * 공고는 99% 이상이 그 시도의 시군구 코드 없이 `전체`로 열렸고, 나머지 시도는 가장 높은 경기가 49.5%다. 옛 광주(05)와 전남(13)은 넣지 않는다. 두 지역의
 * 공고는 전남광주(18)의 시군구 코드로 나온다.
 *
 * 목록을 적어 두는 까닭은 비율을 그때그때 세면 경기처럼 절반 근처인 시도의 자리가 build마다 바뀌어서다.
 */
const UNDIVIDED_SIDO_PREFIXES = ["01", "02", "03", "04", "06", "07", "16", "17"] as const;

/**
 * 참가제한지역 코드(`opened_code_value_id`)마다 고객 사업장의 자리를 세는 지역(`code_value_id`)이다(ADR 0146 결정 7). 시도 하나가 한 자리인 시도의
 * 시군구 코드는 그 시도의 `전체`로 모으고(`undivided`), 시군구로 나누는 시도의 `전체` 코드는 어느 시군구의 사업장인지 말해 주지 않아 뺀다.
 *
 * 공고를 셀 때 `undivided`인 줄은 그 지역만 연 공고에서만 쓴다. 서울과 경기를 함께 연 공고에서는 `경기/전체`가 빠지므로, 그대로 세면 경기의 사업장이
 * 서울 자리에 든다(2026-12-25 운영 자료에서 한 해 20건 이상 넣은 업체 5,084곳 가운데 413곳).
 *
 * 자리를 세는 쪽과 받을 수를 저장하는 쪽이 이 조각을 함께 써야 아무도 들 수 없는 지역에 받을 수가 생기지 않는다. `eligibility_area_code` CTE가 `with`
 * 목록에 있어야 한다.
 */
export function seatAreaCte(): SQL {
  const undivided = sql`opened.sido_prefix in (${sql.join(UNDIVIDED_SIDO_PREFIXES.map((prefix) => sql`${prefix}`), sql`, `)})`;
  return sql`
    seat_area as materialized (
      select opened.code_value_id as opened_code_value_id, ${undivided} as undivided,
             seat.code_value_id, seat.code, seat.scheme, seat.label
        from eligibility_area_code opened
        join eligibility_area_code seat
          on seat.code = case when ${undivided} then opened.sido_prefix || '000' else opened.code end
       where ${undivided} or opened.code <> opened.sido_prefix || '000'
    )
  `;
}

/**
 * 행마다 실린 제한지역 코드 목록이다. 관측이 없으면 `json_agg`가 null을 돌려주고 그 null이 그대로
 * `제한지역 미관측`이 된다 — 빈 배열로 바꾸면 "제한이 없는 공고"와 구분이 사라진다.
 *
 * `code_value_id`를 문자열로 싣는 이유는 JSON 숫자가 bigint를 무손실로 담지 못하기 때문이다(ADR 0018).
 */
export function eligibilityAreasLateral(revisionColumn: SQL, alias: string): SQL {
  return sql`
    left join lateral (
      select json_agg(
               json_build_object(
                 'code_value_id', code.code_value_id::text,
                 'code', code.code,
                 'scheme', code.scheme,
                 'label', code.label
               )
               order by code.code
             ) as areas
        from core.auction_revision_code_value link
        join eligibility_area_code code on code.code_value_id = link.code_value_id
       where link.auction_revision_id = ${revisionColumn}
         and link.role = ${ELIGIBILITY_AREA_ROLE}
    ) ${sql.raw(alias)} on true`;
}

/**
 * 선택 화면이 그리는 시도 묶음이다. 계층을 만드는 자리는 여기 하나뿐이다.
 *
 * `앞 두 자리 + '000'`이 그 시도의 `전체` 코드라는 것은 **이 체계 하나의 소스 형식 사실**이다
 * (`15000 경남/전체`, `15653 경남/김해시`). 다른 체계로 옮겨 쓰지 않는다 — 특히 eaT `SGG_CD`의 뒤 세
 * 자리를 시군구 코드로 읽는 것은 ADR 0035가 이미 기각했다(같은 코드가 여러 이름을 갖는다). 여기서 자른
 * 문자열은 같은 체계의 `code_value`로 되돌려지고, 화면과 저장은 그 결과의 **숫자 id만** 쓴다. 문자열이
 * 키가 되는 자리는 이 질의 안에서 끝난다(AGENTS 2).
 *
 * 라벨이 관측되지 않은 코드도 감춘다면 그 코드로 제한된 공고를 아무도 고를 수 없게 된다. 실측 186개 중
 * 2개가 그 상태이므로 목록에 남기고 화면이 코드 문자열로 부른다(AGENTS 3).
 */
export function eligibilityAreaCatalogQuery(): SQL {
  return sql`
    with ${eligibilityAreaCodeCte()}
    select whole.code_value_id::text as all_code_value_id,
           whole.code as all_code,
           whole.scheme as all_scheme,
           whole.label as all_label,
           coalesce((
             select json_agg(
                      json_build_object(
                        'code_value_id', part.code_value_id::text,
                        'code', part.code,
                        'scheme', part.scheme,
                        'label', part.label
                      ) order by part.code
                    )
               from eligibility_area_code part
              where part.sido_prefix = whole.sido_prefix
                and part.code_value_id <> whole.code_value_id
           ), '[]'::json) as parts
      from eligibility_area_code whole
     where whole.code = whole.sido_prefix || '000'
     order by whole.code
  `;
}
