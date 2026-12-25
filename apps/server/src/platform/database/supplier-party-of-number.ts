/** @module 책임: 사업자번호 하나가 가리키는 업체를 찾는 SQL 조각을 계정과 공고 조회가 함께 쓰도록 한곳에 둔다(ADR 0032 §7). */
import { CODE_SCHEME_NAMES } from "@eatbid/contracts";
import { sql, type SQL } from "drizzle-orm";

/** 원천의 사업자번호 코드 체계 이름이다. */
export const BUSINESS_NUMBER_SCHEME = CODE_SCHEME_NAMES.businessNumber;

/**
 * 원본이 관측한 사업자번호 코드는 하이픈 없는 열 자리로 오지만 소스가 그 표기를 보장하지는 않는다.
 * 두 표기를 정확한 값으로 열거해 대조하면 `code_value_scheme_code_key` index를 그대로 쓰면서도 표기
 * 차이 하나로 모든 등록이 미관측이 되는 일을 막는다. 유사도나 부분 일치로 넓히지는 않는다.
 */
function businessNumberCandidates(number: SQL): SQL {
  return sql`(
  ${number}::text,
  substr(${number}::text, 1, 3) || '-'
    || substr(${number}::text, 4, 2) || '-'
    || substr(${number}::text, 6, 5)
)`;
}

/**
 * 번호 하나가 가리키는 업체 수와 가장 작은 업체 번호를 내는 lateral이다. 등록 목록과 운영자 확인 대상(ADR 0090 결정 8)이 같은 규칙을
 * 쓰도록 대조는 이 조각 하나에만 둔다 — 두 곳에 살면 한쪽만 바뀌는 순간 같은 번호가 화면마다 다른 업체에 이어진다.
 */
export function supplierPartyOf(number: SQL): SQL {
  return sql`(
      select count(distinct supplier.supplier_party_id) as supplier_party_count,
             min(supplier.supplier_party_id) as supplier_party_id
      from core.code_scheme scheme
      join core.code_value value
        on value.code_scheme_id = scheme.code_scheme_id
       and value.code in ${businessNumberCandidates(number)}
      join core.supplier_party supplier
        on supplier.business_number_code_value_id = value.code_value_id
      where scheme.namespace = ${BUSINESS_NUMBER_SCHEME}
    )`;
}
