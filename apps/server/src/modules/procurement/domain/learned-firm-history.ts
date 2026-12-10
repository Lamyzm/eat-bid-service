/**
 * @module 책임: 계정의 학습 지정 이력으로 한 시각에 값 받는 업체였던 업체를 되짚는 순수 규칙을 소유한다(ADR 0090 결정 10, #628).
 *
 * 성적 장부는 줄마다 "그 줄의 시각에 이 계정이 이 업체에 학습 값을 받았나"를 가른다. 지금의 값 받는 업체 하나를 모든 줄에 쓰면 운영자가
 * 지정을 바꾸는 순간 지난 장부가 뒤집힌다 — 실제로 값을 받던 업체의 줄은 밖이 되고, 값을 받은 적 없는 업체의 줄은 안이 된다. 그래서
 * 그 시각에 열려 있던 지정(`designated_at`~`ended_at`)으로 오늘 값 판정과 같은 규칙(`learnedFirmOf`)을 다시 적용한다.
 */
import { Temporal } from "@eatbid/domain";

import { learnedFirmOf, type AccountBusiness } from "./number-holding";

/** 학습 지정 한 줄의 유효 구간이다(반열림 `[시작, 끝)`). 지금 지정은 끝이 null이다. */
export interface LearnedFirmDesignationPeriod {
  readonly supplierPartyId: bigint;
  readonly startsAt: Temporal.Instant;
  readonly endsAt: Temporal.Instant | null;
}

/**
 * 장부가 값 받는 업체를 되짚는 데 쓰는 계정 사실이다.
 * - `businesses`는 지금의 사업장 목록이다. 사업장 등록·연결의 이력은 되짚지 않는다 — 장부가 보이는 사업장이 이미 지금 등록한 것뿐이라서다.
 * - `designations`는 계정의 지정 이력 전부다. 이력이 비어 있는 구간(지정 도입 전, 지정을 닫은 뒤)은 지정이 없는 계정과 같이 첫 등록
 *   사업장의 업체가 값 받는 업체다. 오늘 값 판정이 지정 없는 계정에 주는 업체와 같다.
 */
export interface LedgerAccountFirms {
  readonly businesses: readonly AccountBusiness[];
  readonly designations: readonly LearnedFirmDesignationPeriod[];
}

function designationAt(designations: readonly LearnedFirmDesignationPeriod[], at: Temporal.Instant): bigint | null {
  let found: LearnedFirmDesignationPeriod | null = null;
  for (const designation of designations) {
    if (Temporal.Instant.compare(designation.startsAt, at) > 0) continue;
    if (designation.endsAt !== null && Temporal.Instant.compare(designation.endsAt, at) <= 0) continue;
    // 지정은 계정마다 하나만 열려 있다(부분 unique). 그래도 겹치면 나중에 쓴 지정이 이긴다 — 새 지정이 옛 지정을 닫는 쓰기 순서와 같다.
    if (found === null || Temporal.Instant.compare(designation.startsAt, found.startsAt) >= 0) found = designation;
  }
  return found?.supplierPartyId ?? null;
}

/**
 * 그 시각에 이 계정의 값 받는 업체다. 그때 열려 있던 지정이 계정 사업장의 업체로 이어지면 그 업체이고, 지정이 없던 때(지정 도입 전,
 * 지정을 닫은 뒤)나 지정 업체가 계정에 없으면 첫 대조 사업장의 업체다 — 그때 값 판정이 쓰던 규칙과 같다. 업체로 이어진 사업장이
 * 없으면 null이다.
 */
export function learnedFirmAt(account: LedgerAccountFirms, at: Temporal.Instant): bigint | null {
  return learnedFirmOf(account.businesses, designationAt(account.designations, at))?.supplierPartyId ?? null;
}
