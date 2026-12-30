/**
 * @module 책임: 운영 고객 화면이 같은 말로 쓰는 고객 이름·만료일과 남은 날·사유·거절 이유의 화면 글을 소유한다.
 *
 * 말의 정본은 admin-area §3·§6.4와 state-words §3.2다. 목록과 고객 한 명이 같은 함수를 써야 같은 상태가 같은 말로 보인다.
 */
import { Temporal } from '@eatbid/domain';

import type {
  AccountPassCommandResult,
  AccountPassGrantReason,
  AccountPassRejection,
  AccountPassTerminationReason,
  OperatorCustomerName
} from '@/api/operator';
import { expiresOnOf, kstDateOf } from '@/app/(admin)/admin/_utils/pass-dates';
import { dateText } from '@/app/(admin)/admin/_utils/operator-text';

export function expiryText(endsAt: string, today: Temporal.PlainDate): string {
  return dateText(expiresOnOf(endsAt), today);
}

/** 오늘부터 만료일까지 남은 날이다. 만료일 당일은 0이고 지났으면 음수다. */
export function daysLeftOf(endsAt: string, today: Temporal.PlainDate): number {
  return today.until(expiresOnOf(endsAt), { largestUnit: 'day' }).days;
}

/** 만료일 곁의 글이다. 오늘 끈 계정도 만료일이 오늘이라 `오늘 만료`다. */
export function expiryNoteText(daysLeft: number): string {
  if (daysLeft === 0) return '오늘 만료';
  return daysLeft > 0 ? `${daysLeft}일 남음` : `${-daysLeft}일 지남`;
}

export function joinedDateText(createdAt: string, today: Temporal.PlainDate): string {
  return dateText(kstDateOf(Temporal.Instant.from(createdAt)), today);
}

/** 운영자 이름 → 상호 `외 N` → `이름 없음 · 가입 날짜`(admin-area §3.1). */
export function customerNameText(
  name: OperatorCustomerName,
  createdAt: string,
  today: Temporal.PlainDate
): string {
  switch (name.kind) {
    case 'operator':
      return name.text;
    case 'business':
      return name.otherBusinessCount > 0
        ? `${name.label} 외 ${name.otherBusinessCount}`
        : name.label;
    case 'unnamed':
      return `이름 없음 · ${joinedDateText(createdAt, today)} 가입`;
  }
}

export const GRANT_REASON_TEXT: Readonly<Record<AccountPassGrantReason, string>> = {
  payment: '입금',
  pilot: '시범',
  free: '무료',
  correction: '정정'
};

export const TERMINATION_REASON_TEXT: Readonly<Record<AccountPassTerminationReason, string>> = {
  refund: '환불',
  correction: '정정',
  other: '기타'
};

/** 명령 결과에서 누른 자리가 말할 거절 이유다. 저장했거나 아직 답이 없으면 null이다. */
export function rejectedTextOf(
  result: AccountPassCommandResult | undefined,
  today: Temporal.PlainDate
): string | null {
  return result?.kind === 'rejected' ? rejectionText(result.rejection, today) : null;
}

/** 저장하지 못한 이유를 운영자 말로 옮긴다. 결과 union은 계약 그대로 두고 글만 바꾼다. */
export function rejectionText(rejection: AccountPassRejection, today: Temporal.PlainDate): string {
  switch (rejection.reason) {
    case 'pass-active':
      return `이미 이용 중이에요 · 만료일 ${expiryText(rejection.endsAt, today)}`;
    case 'expiry-before-start':
      return '만료일이 시작일보다 앞이에요';
    case 'pass-ended':
      return '그사이 만료됐어요';
    case 'not-latest':
      return '가장 나중 기간부터 취소해 주세요';
    case 'cancel-deadline-passed':
      return '취소 기한이 지났어요';
    case 'not-cancelable':
      return '취소할 수 없는 기간이에요';
    case 'no-active-pass':
      return '만료된 계정이에요';
    case 'confirmation-mismatch':
      return '고객 번호가 달라요';
    case 'termination-in-past':
      return '끄는 날은 오늘부터 고를 수 있어요';
    case 'termination-after-pass-end':
      return `끄는 날은 만료일(${expiryText(rejection.endsAt, today)})까지 고를 수 있어요`;
    case 'memo-required':
      return '기타 사유는 메모를 적어 주세요';
  }
}
