/**
 * @module 책임: 목록 줄의 한 번 누름 연장이 쓸 기간·사유(지난번 그대로)와, 오늘 연장한 줄·일괄 연장에서 지난번 기간이 다른 고객을 가른다.
 *
 * 규칙의 정본은 admin-area §7·§7.2다. 지난번이 `직접`(개월 수 없음)·`시범`·`무료`면 같은 것을 다시 주는 것이 맞는지 운영자가 골라야
 * 하므로 한 번 누름을 두지 않는다.
 */
import type { Temporal } from '@eatbid/domain';

import type { AccountPassGrantReason, OperatorCustomerSummary } from '@/api/operator';

import { kstDateOfText } from '@/app/(admin)/admin/_utils/pass-dates';

export interface ExtensionPlan {
  readonly months: number;
  readonly reason: AccountPassGrantReason;
  readonly payerName: string | null;
}

const ONE_PRESS_REASONS: ReadonlySet<AccountPassGrantReason> = new Set(['payment', 'correction']);

/** 이용권을 받은 적이 있는 고객만 연장한다. 받은 적 없는 고객은 고객 화면에서 발급한다. */
export function oneClickPlan(customer: OperatorCustomerSummary): ExtensionPlan | null {
  const last = customer.pass.lastPass;
  if (customer.pass.state === 'none' || last === null || last.months === null) return null;
  if (!ONE_PRESS_REASONS.has(last.reason)) return null;
  return { months: last.months, reason: last.reason, payerName: customer.payerName };
}

export interface TodayExtension {
  /** 끝난 계정을 연장하면 서버는 지금부터 새로 켠 것(`granted`)으로 남긴다. 뒤에 이어 붙인 것은 `extended`다. */
  readonly kind: 'granted' | 'extended';
  readonly workspaceId: string;
  readonly accountPassId: string;
  readonly previousEndsAt: string | null;
  readonly nextEndsAt: string | null;
}

/**
 * 오늘 켜거나 연장했고 아직 취소할 수 있는 줄이다. 서버가 가장 나중 줄의 취소 기한을 줄 때만 취소를 보인다 — 기한 셈은 서버가 소유한다.
 * 끝난 계정을 연장한 줄을 빼면 같은 자리에 연장 단추가 다시 서서, 한 번 더 누른 것이 두 번째 연장이 된다.
 */
export function todayExtensionOf(
  customer: OperatorCustomerSummary,
  today: Temporal.PlainDate
): TodayExtension | null {
  const event = customer.pass.latestEvent;
  if (event === null || event.cancelableUntil === null) return null;
  if (event.kind !== 'granted' && event.kind !== 'extended') return null;
  if (!kstDateOfText(event.occurredAt).equals(today)) return null;
  return {
    kind: event.kind,
    workspaceId: customer.workspaceId,
    accountPassId: event.accountPassId,
    previousEndsAt: event.previousEndsAt,
    nextEndsAt: event.nextEndsAt
  };
}

/** 일괄 연장 띠가 이름으로 짚는 고객이다: 지난번 기간이 고른 기간과 다르거나 개월 수로 받지 않은 곳. */
export function differingLastPeriods(
  customers: readonly OperatorCustomerSummary[],
  months: number
): readonly { readonly workspaceId: string; readonly months: number | null }[] {
  return customers
    .filter((customer) => customer.pass.lastPass?.months !== months)
    .map((customer) => ({
      workspaceId: customer.workspaceId,
      months: customer.pass.lastPass?.months ?? null
    }));
}
