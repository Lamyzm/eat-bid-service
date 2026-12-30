/**
 * @module 책임: 고객 목록 한 줄의 상태 태그·만료일 두 줄·사업장마다 살펴볼 것을 화면 글로 옮긴다(admin-area §7 줄).
 * 남은 날은 서버가 답한 시각의 한국 날짜로 센다.
 */
import type { Temporal } from '@eatbid/domain';

import type { OperatorCustomerListBusiness, OperatorCustomerSummary } from '@/api/operator';
import { dateText, momentText } from '@/app/(admin)/admin/_utils/operator-text';
import { expiresOnOf } from '@/app/(admin)/admin/_utils/pass-dates';
import { businessFlagsOf } from '@/app/(admin)/admin/customers/_utils/present-business';
import { daysLeftOf, expiryNoteText } from '@/app/(admin)/admin/customers/_utils/present-customer';
import type { Tone } from '@/shared/ui/tone-tag';

export interface RowState {
  readonly text: string;
  readonly tone: Tone;
}

export function rowStateOf(customer: OperatorCustomerSummary, today: Temporal.PlainDate): RowState {
  if (customer.isNew) return { text: '새 고객', tone: 'brand' };
  const { state, endsAt } = customer.pass;
  if (state === 'none' || endsAt === null) return { text: '꺼짐', tone: 'neutral' };
  if (state === 'expired') return { text: '만료', tone: 'danger' };
  if (state === 'active') return { text: '이용 중', tone: 'neutral' };
  const left = daysLeftOf(endsAt, today);
  return { text: left <= 0 ? '오늘 만료' : `만료 ${left}일 전`, tone: 'caution' };
}

/** 만료일 칸이다. 곧 만료되는 줄은 태그가 이미 남은 날을 말하므로 날짜만 보인다. */
export interface RowExpiry {
  readonly text: string;
  readonly kind: 'expiry' | 'applied' | 'none';
  readonly note: string | null;
  readonly late: boolean;
}

export function rowExpiryOf(
  customer: OperatorCustomerSummary,
  today: Temporal.PlainDate
): RowExpiry {
  if (customer.isNew) {
    return {
      kind: 'applied',
      text: momentText(customer.createdAt, today),
      note: '신청',
      late: false
    };
  }
  const { state, endsAt } = customer.pass;
  if (endsAt === null) return { kind: 'none', text: '–', note: null, late: false };
  const left = daysLeftOf(endsAt, today);
  const text = dateText(expiresOnOf(endsAt), today);
  switch (state) {
    case 'ending':
      return { kind: 'expiry', text, note: null, late: false };
    case 'expired':
      return { kind: 'expiry', text, note: expiryNoteText(left), late: true };
    default:
      return { kind: 'expiry', text, note: expiryNoteText(left), late: false };
  }
}

/** 살펴볼 것이 있는 사업장이 앞에 온다. 나머지는 등록한 차례 그대로다. */
export function businessesInView(
  businesses: readonly OperatorCustomerListBusiness[]
): readonly OperatorCustomerListBusiness[] {
  const rank = (business: OperatorCustomerListBusiness) =>
    businessFlagsOf(business, () => null).length > 0 ? 0 : 1;
  return businesses.toSorted((left, right) => rank(left) - rank(right));
}
