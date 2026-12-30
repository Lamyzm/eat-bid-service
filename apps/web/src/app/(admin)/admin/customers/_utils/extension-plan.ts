/**
 * @module 책임: 한 번 누름 연장 단추가 지금 할 일(지난번 기간·사유 그대로 연장, 오늘 연장한 것 취소)과, 일괄 연장에서 지난번 기간이 다른
 * 고객을 고른다. 목록 줄과 고객 한 명 화면이 같은 판정을 쓴다.
 *
 * 규칙의 정본은 admin-area §7·§7.2다. 지난번이 `직접`(개월 수 없음)·`시범`·`무료`면 같은 것을 다시 주는 것이 맞는지 운영자가 골라야
 * 하므로 한 번 누름을 두지 않는다.
 */
import type { Temporal } from '@eatbid/domain';

import type { AccountPassGrantReason, OperatorCustomerSummary } from '@/api/operator';

import { kstDateOfText } from '@/app/(admin)/admin/_utils/pass-dates';

/**
 * 연장 단추가 읽는 계정이다. 입금자는 비어 있지 않은 마지막 입금자다. 마지막 줄의 입금자가 비어 있어도 그 앞 줄의 이름을 이어 쓰므로
 * `pass.lastPass.payerName`과 다를 수 있다.
 */
export type ExtendTarget = Pick<OperatorCustomerSummary, 'workspaceId' | 'pass' | 'payerName'>;

export interface ExtensionPlan {
  readonly months: number;
  readonly reason: AccountPassGrantReason;
  readonly payerName: string | null;
}

export interface TodayExtension {
  /** 끝난 계정을 연장하면 서버는 지금부터 새로 켠 것(`granted`)으로 남긴다. 뒤에 이어 붙인 것은 `extended`다. */
  readonly kind: 'granted' | 'extended';
  readonly accountPassId: string;
}

export type ExtendAction =
  | { readonly kind: 'extend'; readonly plan: ExtensionPlan }
  | { readonly kind: 'cancel'; readonly extension: TodayExtension };

const ONE_PRESS_REASONS: ReadonlySet<AccountPassGrantReason> = new Set(['payment', 'correction']);

/** 이용권을 받은 적이 있는 고객만 연장한다. 받은 적 없는 고객은 고객 화면에서 계정을 켠다. */
function oneClickPlan({ pass, payerName }: ExtendTarget): ExtensionPlan | null {
  const last = pass.lastPass;
  if (pass.state === 'none' || last === null || last.months === null) return null;
  if (!ONE_PRESS_REASONS.has(last.reason)) return null;
  return { months: last.months, reason: last.reason, payerName };
}

/**
 * 오늘 켜거나 연장했고 아직 취소할 수 있는 줄이다. 서버가 가장 나중 줄의 취소 기한을 줄 때만 취소를 보인다. 기한 셈은 서버가 소유한다.
 * 끝난 계정을 연장한 줄을 빼면 같은 자리에 연장 단추가 다시 서서, 한 번 더 누른 것이 두 번째 연장이 된다.
 */
function todayExtensionOf(
  { pass }: ExtendTarget,
  today: Temporal.PlainDate
): TodayExtension | null {
  const event = pass.latestEvent;
  if (event === null || event.cancelableUntil === null) return null;
  if (event.kind !== 'granted' && event.kind !== 'extended') return null;
  if (!kstDateOfText(event.occurredAt).equals(today)) return null;
  return { kind: event.kind, accountPassId: event.accountPassId };
}

/** 한 번 누름 단추가 지금 할 일이다. 기간과 사유를 골라야 하거나 켠 적이 없으면 없다. */
export function extendActionOf(
  target: ExtendTarget,
  today: Temporal.PlainDate
): ExtendAction | null {
  const extension = todayExtensionOf(target, today);
  if (extension !== null) return { kind: 'cancel', extension };
  const plan = oneClickPlan(target);
  return plan === null ? null : { kind: 'extend', plan };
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
