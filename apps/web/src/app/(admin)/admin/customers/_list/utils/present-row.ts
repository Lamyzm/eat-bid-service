/**
 * @module 책임: 고객 목록 한 줄의 이름·상태 태그·만료일 두 줄·맡은 지역·사업장마다 살펴볼 것과, 일괄 연장에 고를 수 있는지를 정한다(admin-area §7 줄).
 * 남은 날은 서버가 답한 시각의 한국 날짜로 센다.
 */
import { Temporal } from '@eatbid/domain';

import type { OperatorCustomerListBusiness, OperatorCustomerSummary } from '@/api/operator';
import { dateText, momentText } from '@/app/(admin)/admin/_utils/operator-text';
import { expiresOnOf, kstDateOf } from '@/app/(admin)/admin/_utils/pass-dates';
import { seatAreaText } from '@/app/(admin)/admin/_utils/seat-names';
import { businessFlagsOf } from '@/app/(admin)/admin/customers/_utils/present-business';
import { daysLeftOf, expiryNoteText } from '@/app/(admin)/admin/customers/_utils/present-customer';
import type { Tone } from '@/shared/ui/tone-tag';

/** 일괄 연장은 이용 중인 계정만 받는다. 만료된 계정은 오늘부터 새로 켜는 것이라 자기 줄의 단추로 한 명씩 한다(admin-area §7.2). */
export function isSelectable(customer: OperatorCustomerSummary): boolean {
  return customer.pass.state === 'active' || customer.pass.state === 'ending';
}

/** 가입 날짜는 옆 칸이 말한다. 이름 자리에 함께 적으면 세 줄이 되어 그 줄만 높아진다. */
export function shownName(
  customer: OperatorCustomerSummary,
  nameOf: (customer: OperatorCustomerSummary) => string
): string {
  return customer.name.kind === 'unnamed' ? '이름 없음' : nameOf(customer);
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
    const applied = kstDateOf(Temporal.Instant.from(customer.createdAt));
    return {
      kind: 'applied',
      // 지난해 신청은 날짜만 적는다. 연도와 시각을 함께 적으면 칸을 넘어 옆 단추에 가린다.
      text:
        applied.year === today.year
          ? momentText(customer.createdAt, today)
          : dateText(applied, today),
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

/** 맡은 지역 칸이다. `missing`은 이용 중인데 맡은 지역이 없는 고객이고, 켜지 않았거나 끝난 고객에게는 묻지 않는다(`지역 없음` 칸과 같은 뜻). */
export type RowAreas =
  | { readonly kind: 'areas'; readonly first: string; readonly rest: string | null }
  | { readonly kind: 'missing' }
  | { readonly kind: 'none' };

export function rowAreasOf(customer: OperatorCustomerSummary): RowAreas {
  const areas = customer.seatAreas;
  // 배포가 겹치는 동안의 옛 서버는 맡은 지역을 싣지 않는다. 모르는 것을 `지역 없음`이라고 하지 않는다.
  if (areas === undefined) return { kind: 'none' };
  const [first] = areas;
  if (first !== undefined) {
    const rest = areas.length - 1;
    return { kind: 'areas', first: seatAreaText(first), rest: rest === 0 ? null : `외 ${rest}곳` };
  }
  return isSelectable(customer) ? { kind: 'missing' } : { kind: 'none' };
}

/** 살펴볼 것이 있는 사업장이 앞에 온다. 나머지는 등록한 차례 그대로다. */
export function businessesInView(
  businesses: readonly OperatorCustomerListBusiness[]
): readonly OperatorCustomerListBusiness[] {
  const rank = (business: OperatorCustomerListBusiness) =>
    businessFlagsOf(business).length > 0 ? 0 : 1;
  return businesses.toSorted((left, right) => rank(left) - rank(right));
}
