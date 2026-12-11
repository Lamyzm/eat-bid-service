/**
 * @module 책임: 고객 한 명 화면의 이용권 판과 변경 이력이 쓰는 셈과 글을 소유한다 — 살아 있는 기간 고르기, 변경 이력 한 줄의 `무엇을`,
 * 취소 기한 글, 해지 시점의 만료일.
 */
import { Temporal } from '@eatbid/domain';

import type {
  AccountPass,
  AccountPassEvent,
  AccountPassGrantReason,
  AccountPassTerminationReason,
  OperatorAccountPass
} from '@/api/operator';

import { expiresOnOf, kstDateOf, kstDateOfText } from '@/app/(admin)/admin/_utils/pass-dates';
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
