/**
 * @module 책임: 계정의 학습 업체가 무엇인지와, 운영자가 정한 번호 연결을 언제까지 무를 수 있는지를 가르는 순수 규칙을 소유한다(ADR 0089 결정 3·4).
 *
 * 번호가 어느 계정의 묶음에 드는지는 여기서 정하지 않는다. 그 규칙은 `shared/value-split/domain/number-group` 하나다(ADR 0148 결정 4). 학습 업체도
 * 묶음을 보지 않는다 — 같은 번호가 여러 계정에 있어도 계정마다 자기 사업장의 값을 받는다(#473).
 */
import { Temporal } from "@eatbid/domain";

import { KST_TIME_ZONE } from "./kst-month";

/** 계정의 사업장 하나다. 등록 순서대로 온다. `supplierPartyId`는 서버 대조로 이어진 업체이고 없으면 null이다. */
export interface AccountBusiness {
  readonly registeredBusinessId: bigint;
  readonly supplierPartyId: bigint | null;
}

export type LearnedFirm =
  | { readonly supplierPartyId: bigint; readonly source: "designated" }
  | { readonly supplierPartyId: bigint; readonly source: "first-business" };

/**
 * 계정의 학습 업체다. 명시 지정이 이 계정 사업장의 업체로 이어지면 그 업체이고, 아니면(지정이 없거나 그 사업장을 뺐으면) 업체가 이어진 첫 등록
 * 사업장의 업체다(ADR 0089 결정 4, 사용자 결정 A). 업체가 이어진 사업장이 없으면 null이다.
 */
export function learnedFirmOf(
  businesses: readonly AccountBusiness[],
  designatedSupplierPartyId: bigint | null,
): LearnedFirm | null {
  const linked = businesses.filter((business) => business.supplierPartyId !== null);
  if (designatedSupplierPartyId !== null && linked.some((business) => business.supplierPartyId === designatedSupplierPartyId)) {
    return { supplierPartyId: designatedSupplierPartyId, source: "designated" };
  }
  const first = linked[0]?.supplierPartyId;
  return first === undefined || first === null ? null : { supplierPartyId: first, source: "first-business" };
}

/**
 * 연결 계정 결정을 무를 수 있는 마지막 시각이다. 오늘 정한 것은 오늘 안(KST 자정 전)에 무른다(가장 나중 줄 규칙, admin-area §7.1).
 * 그 뒤에 옮기려면 새 결정(`연결 바꾸기`)을 남긴다 — 하루 넘게 값이 나간 결정을 지우듯 무르면 지난 장부의 근거가 흐려진다.
 */
export function numberLinkCancelDeadline(decidedAt: Temporal.Instant): Temporal.Instant {
  return decidedAt
    .toZonedDateTimeISO(KST_TIME_ZONE)
    .toPlainDate()
    .add({ days: 1 })
    .toZonedDateTime({ timeZone: KST_TIME_ZONE })
    .toInstant();
}
