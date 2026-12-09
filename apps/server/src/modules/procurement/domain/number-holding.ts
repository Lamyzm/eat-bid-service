/**
 * @module 책임: 같은 사업자번호가 여러 계정에 있을 때 그 번호의 값을 받는 계정(연결 계정)과, 계정의 학습 업체가 무엇인지를 가르는 순수 규칙을 소유한다.
 *
 * 연결 계정 결정 쓰기, 학습 지정 쓰기, 결정 전에 다른 계정에 생길 일 미리 보기가 모두 이 규칙 하나로 계산해야 미리 본 결과와
 * 실제 결과가 어긋나지 않는다(ADR 0089 결정 3·4). 값 판정(#377)과 계산 대상 view(#379)도 같은 규칙을 따른다.
 */
import { Temporal } from "@eatbid/domain";

import { KST_TIME_ZONE } from "./kst-month";

/** 한 번호의 활성 등록 하나다. 목록은 등록 시각, 같으면 등록 번호 순이다. */
export interface NumberRegistration {
  readonly workspaceId: bigint;
  readonly registeredBusinessId: bigint;
}

/**
 * 번호의 값을 받는 계정이다. 운영자 결정이 있으면 그 계정이고(그 계정이 등록을 물렸어도 다른 계정으로 넘어가지 않는다 — 넘기는 일은
 * 운영자의 `연결 바꾸기`다), 없으면 가장 먼저 등록한 계정이다. 먼저 등록한 쪽은 결정 전부터 값을 받던 고객이라 그대로 둔다
 * (ADR 0089 결정 3 "기존 고객 회귀 없음"). 등록이 없으면 null이다.
 */
export function numberHolder(
  registrations: readonly NumberRegistration[],
  decidedWorkspaceId: bigint | null,
): bigint | null {
  if (decidedWorkspaceId !== null) return decidedWorkspaceId;
  return registrations[0]?.workspaceId ?? null;
}

/**
 * 연결 계정 결정 전에 늦게 등록한 쪽이다. 이 계정에는 연결 계정을 정하기 전까지 이용권을 줄 수 없다(ADR 0089 결정 3).
 * 등록이 하나뿐이면 같은 번호 문제가 없다.
 */
export function awaitsNumberLink(
  workspaceId: bigint,
  registrations: readonly NumberRegistration[],
  decidedWorkspaceId: bigint | null,
): boolean {
  if (decidedWorkspaceId !== null) return false;
  const distinct = new Set(registrations.map((registration) => registration.workspaceId));
  return distinct.size > 1 && distinct.has(workspaceId) && registrations[0]?.workspaceId !== workspaceId;
}

/** 계정의 사업장 하나다. 등록 순서대로 온다. `supplierPartyId`는 서버 대조로 이어진 업체이고 없으면 null이다. */
export interface AccountBusiness {
  readonly registeredBusinessId: bigint;
  readonly supplierPartyId: bigint | null;
  /** 이 계정이 그 번호의 값을 받는가(`numberHolder`가 이 계정인가). */
  readonly holds: boolean;
}

export type LearnedFirm =
  | { readonly supplierPartyId: bigint; readonly source: "designated" }
  | { readonly supplierPartyId: bigint; readonly source: "first-business" };

/**
 * 계정의 학습 업체다. 명시 지정이 값을 받는 사업장의 업체로 이어지면 그 업체이고, 아니면(지정이 없거나 그 업체를 다른 계정에 넘겼으면)
 * 값을 받는 첫 등록 사업장의 업체다(ADR 0089 결정 4, 사용자 결정 A). 값을 받는 사업장이 없으면 null이다.
 */
export function learnedFirmOf(
  businesses: readonly AccountBusiness[],
  designatedSupplierPartyId: bigint | null,
): LearnedFirm | null {
  const held = businesses.filter((business) => business.holds && business.supplierPartyId !== null);
  if (designatedSupplierPartyId !== null && held.some((business) => business.supplierPartyId === designatedSupplierPartyId)) {
    return { supplierPartyId: designatedSupplierPartyId, source: "designated" };
  }
  const first = held[0]?.supplierPartyId;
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
