/**
 * @module 책임: 고객 한 명 화면의 이용권 판과 변경 이력이 쓰는 셈과 글을 소유한다 — 살아 있는 기간 고르기, 변경 이력 한 줄의 `무엇을`,
 * 취소 기한 글, 발급·연장 폼이 고른 기간의 새 만료일, 해지 시점의 만료일과 해지 폼 값이 보낼 수 있는 명령이 되는지의 판정.
 */
import { Temporal } from '@eatbid/domain';

import type {
  AccountPass,
  AccountPassEvent,
  AccountPassGrantReason,
  AccountPassTerminationPoint,
  AccountPassTerminationReason,
  OperatorAccountPass,
  terminateAccountPass
} from '@/api/operator';

import {
  expiresOnOf,
  kstDateOf,
  kstDateOfText,
  previewExpiry
} from '@/app/(admin)/admin/_utils/pass-dates';
import {
  GRANT_REASON_TEXT,
  TERMINATION_REASON_TEXT,
  expiryText
} from '@/app/(admin)/admin/customers/_utils/present-customer';
import { dateText } from '@/app/(admin)/admin/_utils/operator-text';

function isBefore(left: string | Temporal.Instant, right: string | Temporal.Instant): boolean {
  return Temporal.Instant.compare(left, right) < 0;
}

/** 취소하지 않았고 비지 않았고 아직 끝나지 않은 줄이다. 시작이 이른 것부터다(판이 이미 그 차례다). */
export function livePasses(
  board: OperatorAccountPass,
  now: Temporal.Instant
): readonly AccountPass[] {
  return board.passes.filter(
    (pass) =>
      pass.canceledAt === null && isBefore(pass.startsAt, pass.endsAt) && isBefore(now, pass.endsAt)
  );
}

/** 시작과 끝이 정확히 N달이면 그 수다. 아니면(직접 고른 만료일·해지로 줄어든 줄) 비운다. */
export function monthsOf(pass: AccountPass): number | null {
  const start = kstDateOfText(pass.startsAt);
  const end = kstDateOfText(pass.endsAt);
  for (let months = 1; months <= 12; months += 1) {
    if (start.add({ months }).equals(end)) return months;
  }
  return null;
}

/** 이용권 줄 한 줄의 `12-09부터 1달 · 입금 · 만료일 2027-01-08`이다. */
export function passLineText(pass: AccountPass, today: Temporal.PlainDate): string {
  const months = monthsOf(pass);
  const start = dateText(kstDateOfText(pass.startsAt), today);
  return `${start}부터${months === null ? '' : ` ${months}달`} · ${GRANT_REASON_TEXT[pass.reason]} · 만료일 ${expiryText(pass.endsAt, today)}`;
}

/** 변경 이력의 `무엇을`이다. 화살표 기호만으로 뜻을 전하지 않는다(admin-area §7). */
export function eventText(event: AccountPassEvent, today: Temporal.PlainDate): string {
  const next = event.nextEndsAt === null ? null : expiryText(event.nextEndsAt, today);
  const previous = event.previousEndsAt === null ? null : expiryText(event.previousEndsAt, today);
  switch (event.kind) {
    case 'migrated':
      return `이용권 옮겨 옴${next === null ? '' : ` · 만료일 ${next}`}`;
    case 'granted':
      return `이용권 발급${next === null ? '' : ` · 만료일 ${next}`}`;
    case 'extended':
      return `연장${next === null ? '' : ` · 만료일 ${next}`}${previous === null ? '' : ` · 지난 만료일 ${previous}`}`;
    case 'canceled':
      return next === null ? '취소 · 이용권 없음' : `취소 · 만료일 ${next}로 돌아감`;
    case 'terminated':
      return next === null ? '해지' : `해지 · 만료일 ${next}`;
  }
}

function isTerminationReason(reason: string): reason is AccountPassTerminationReason {
  return Object.hasOwn(TERMINATION_REASON_TEXT, reason);
}

function isGrantReason(reason: string): reason is AccountPassGrantReason {
  return Object.hasOwn(GRANT_REASON_TEXT, reason);
}

/** 해지 사유와 발급 사유는 같은 `correction`이어도 묶음이 달라 사건 종류로 가른다. */
export function eventReasonText(event: AccountPassEvent): string {
  if (event.reason === null) return '–';
  if (event.kind === 'terminated')
    return isTerminationReason(event.reason) ? TERMINATION_REASON_TEXT[event.reason] : '–';
  return isGrantReason(event.reason) ? GRANT_REASON_TEXT[event.reason] : '–';
}

/**
 * 취소 기한 글이다. 오늘 발급한 줄은 만든 날 자정이 기한이라 `오늘 안`, 연장한 줄은 그 기간이 시작되는 때라 `시작 전까지`다
 * (admin-area §7.1). 기한 셈은 서버가 소유하고 화면은 어느 쪽인지만 읽는다.
 */
export function cancelDeadlineText(pass: AccountPass): string | null {
  if (pass.cancelableUntil === null) return null;
  return pass.cancelableUntil === pass.startsAt ? '시작 전까지' : '오늘 안';
}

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

/** 발급·연장 폼의 기간 칩 값이다. `until`은 달력으로 직접 고른 만료일이다. */
export type PassPeriod = '1' | '3' | '6' | '12' | 'until';

/** 기간 칩과 `직접` 달력은 한 질문(얼마나)의 두 손잡이라 한 값으로 둔다. 달력 날은 `직접`을 골랐을 때만 쓴다. */
export interface PassTerm {
  readonly period: PassPeriod | null;
  readonly until: Temporal.PlainDate | null;
}

/** 고른 기간의 새 만료일이다. 아직 고르지 않았거나 `직접`인데 날을 고르지 않았으면 없다. */
export function passTermExpiry(
  term: PassTerm,
  base: { readonly now: Temporal.Instant; readonly liveEndsAt: string | null }
): Temporal.PlainDate | null {
  if (term.period === 'until') return term.until;
  if (term.period === null) return null;
  return previewExpiry({ ...base, months: Number(term.period) });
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
