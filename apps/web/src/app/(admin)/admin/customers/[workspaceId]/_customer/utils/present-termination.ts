/**
 * @module 책임: 이용권 해지 확인 창이 쓰는 셈과 글을 소유한다 — 해지 시점마다 남는 만료일, 고를 수 있는 `N달 뒤`, 단추 글과 해지 폼 값이
 * 보낼 수 있는 명령이 되는지의 판정. 되돌릴 수 없는 명령이라 단추·Enter·결과 상자가 같은 판정을 쓰도록 한 곳에 둔다.
 */
import { Temporal } from '@eatbid/domain';

import type {
  AccountPass,
  AccountPassTerminationPoint,
  AccountPassTerminationReason,
  terminateAccountPass
} from '@/api/operator';

import { expiresOnOf, kstDateOf } from '@/app/(admin)/admin/_utils/pass-dates';
import { dateText } from '@/app/(admin)/admin/_utils/operator-text';

/** 해지 시점마다 남는 만료일이다. 즉시 해지는 만료일이 없다(값이 곧바로 멈춤). */
export function terminationExpiry(
  point:
    | { readonly kind: 'months'; readonly months: number }
    | { readonly kind: 'on'; readonly expiresOn: Temporal.PlainDate },
  now: Temporal.Instant
): Temporal.PlainDate {
  if (point.kind === 'on') return point.expiresOn;
  return kstDateOf(now).add({ months: point.months }).subtract({ days: 1 });
}

/** 살아 있는 마지막 끝의 만료일이다. 해지일은 이 날보다 뒤일 수 없다. */
export function lastExpiry(live: readonly AccountPass[]): Temporal.PlainDate | null {
  const last = live.at(-1);
  return last === undefined ? null : expiresOnOf(last.endsAt);
}

/** 해지일 칩의 `N달 뒤`다. */
export const TERMINATION_MONTHS = ['1', '3'] as const;

/** 해지일은 이용권의 마지막 만료일 뒤일 수 없다. 그 뒤로 가는 `N달 뒤`는 고를 거리가 아니라 고르기에서 뺀다. */
export function terminationMonthChoices(
  live: readonly AccountPass[],
  now: Temporal.Instant
): readonly (typeof TERMINATION_MONTHS)[number][] {
  const last = lastExpiry(live);
  return TERMINATION_MONTHS.filter(
    (months) =>
      last !== null &&
      Temporal.PlainDate.compare(
        terminationExpiry({ kind: 'months', months: Number(months) }, now),
        last
      ) < 0
  );
}

/** 해지일 칩 값이다. `on`은 달력으로 고른 날이다. */
export type TerminationChoice = 'now' | '1' | '3' | 'on';

/** 해지 확인 창의 폼 값이다. 해지일 칩과 달력은 한 질문(언제)이라 한 값으로 둔다. */
export interface TerminationValues {
  readonly point: {
    readonly choice: TerminationChoice | null;
    readonly on: Temporal.PlainDate | null;
  };
  readonly reason: AccountPassTerminationReason | null;
  readonly memo: string;
  readonly confirm: string;
}

/** 고른 해지일을 명령의 해지 시점으로 옮긴다. `날짜 고르기`인데 날을 고르지 않았으면 아직 없다. */
export function terminationPointOf(
  point: TerminationValues['point']
): AccountPassTerminationPoint | null {
  if (point.choice === null) return null;
  if (point.choice === 'now') return { kind: 'now' };
  if (point.choice === 'on') {
    return point.on === null ? null : { kind: 'on', expiresOn: point.on.toString() };
  }
  return { kind: 'months', months: Number(point.choice) };
}

/** 고른 해지일에 남는 만료일이다. 즉시 해지와 아직 고르지 않은 해지일은 없다. */
export function terminationPointExpiry(
  point: TerminationValues['point'],
  now: Temporal.Instant
): Temporal.PlainDate | null {
  const chosen = terminationPointOf(point);
  if (chosen === null || chosen.kind === 'now') return null;
  if (chosen.kind === 'on') return point.on;
  return terminationExpiry({ kind: 'months', months: chosen.months }, now);
}

type TerminateCommand = Parameters<typeof terminateAccountPass>[1];

/**
 * 해지 폼 값이 보낼 수 있는 명령이면 그 명령이고, 아니면 없다. 해지는 되돌릴 수 없어 해지일·사유를 모두 골라야 하고, `기타` 사유는
 * 메모가 있어야 하며, 고객 번호를 그대로 적어야 한다 — 손에 익은 대로 다른 고객을 해지하는 실수를 막는 확인이다. 단추를 켜는 판정과
 * Enter 제출을 막는 판정이 이 함수 하나를 쓴다.
 */
export function terminationCommandOf(
  values: TerminationValues,
  workspaceId: string
): TerminateCommand | null {
  const point = terminationPointOf(values.point);
  const memo = values.memo.trim();
  const confirm = values.confirm.trim();
  if (point === null || values.reason === null || confirm !== workspaceId) return null;
  if (values.reason === 'other' && memo === '') return null;
  return {
    confirmWorkspaceId: confirm,
    point,
    reason: values.reason,
    ...(memo === '' ? {} : { memo })
  };
}

/** 해지 단추 글이다. 해지일을 고르기 전에는 무엇을 할지 정해지지 않았으니 `해지`만 말한다. */
export function terminationActionText(
  point: TerminationValues['point'],
  now: Temporal.Instant,
  today: Temporal.PlainDate
): string {
  const chosen = terminationPointOf(point);
  if (chosen === null) return '해지';
  const expiry = terminationPointExpiry(point, now);
  return expiry === null ? '즉시 해지' : `만료일 ${dateText(expiry, today)}로 해지`;
}
