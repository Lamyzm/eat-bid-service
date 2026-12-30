/**
 * @module 책임: 고객 목록 한 줄의 상태 태그·만료일 두 줄·사업장마다 살펴볼 것을 화면 글로 옮긴다(admin-area §7 줄).
 * 남은 날은 서버가 답한 시각의 한국 날짜로 센다.
 */
import type { Temporal } from '@eatbid/domain';

import type { OperatorCustomerListBusiness, OperatorCustomerSummary } from '@/api/operator';
import { dateText, momentText } from '@/app/(admin)/admin/_utils/operator-text';
import { expiresOnOf } from '@/app/(admin)/admin/_utils/pass-dates';
import type { Tone } from '@/shared/ui/tone-tag';

/** 오늘부터 만료일까지 남은 날이다. 만료일 당일은 0이고 지났으면 음수다. */
export function daysLeftOf(endsAt: string, today: Temporal.PlainDate): number {
  return today.until(expiresOnOf(endsAt), { largestUnit: 'day' }).days;
}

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
      return { kind: 'expiry', text, note: `${-left}일 지남`, late: true };
    default:
      return { kind: 'expiry', text, note: `${left}일 남음`, late: false };
  }
}

export interface BusinessFlag {
  readonly text: string;
  /** `caution`은 값이 나가지 않는 까닭, `same`은 다른 고객도 등록한 번호다. */
  readonly kind: 'caution' | 'same';
}

/** 사업장에서 살펴볼 것이다. 같은 번호를 등록한 고객이 이 화면에 있으면 이름으로, 없으면 고객 번호로 짚는다. */
export function businessFlagsOf(
  business: OperatorCustomerListBusiness,
  nameOfWorkspace: (workspaceId: string) => string | null
): readonly BusinessFlag[] {
  const flags: BusinessFlag[] = [];
  if (business.status === 'unobserved') flags.push({ kind: 'caution', text: '투찰 기록 못 찾음' });
  if (business.status === 'conflict') flags.push({ kind: 'caution', text: 'eaT 업체가 둘' });
  const [first, ...others] = business.sameNumberWorkspaceIds;
  if (first !== undefined) {
    const name = nameOfWorkspace(first) ?? `고객 ${first}`;
    flags.push({
      kind: 'same',
      text: others.length === 0 ? `${name}도 등록` : `${name} 외 ${others.length}명도 등록`
    });
  }
  return flags;
}

/** 살펴볼 것이 있는 사업장이 앞에 온다. 나머지는 등록한 차례 그대로다. */
export function businessesInView(
  businesses: readonly OperatorCustomerListBusiness[]
): readonly OperatorCustomerListBusiness[] {
  const rank = (business: OperatorCustomerListBusiness) =>
    businessFlagsOf(business, () => null).length > 0 ? 0 : 1;
  return businesses.toSorted((left, right) => rank(left) - rank(right));
}
