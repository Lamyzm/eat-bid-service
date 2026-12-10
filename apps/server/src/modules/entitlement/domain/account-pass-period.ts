/**
 * @module 책임: 계정 이용권의 발급·연장 기간, 취소 기한, 해지 시점을 KST 달력으로 정하는 규칙을 소유한다(ADR 0089 결정 2).
 *
 * DB와 시계를 모르는 순수 함수다. 기간은 반열림 `[시작, 끝)`이고 끝은 KST 0시다. 화면의 만료일은 끝 직전의 KST 날짜다 — 12-09에
 * 1달을 발급하면 끝은 2027-01-09 0시이고 만료일은 2027-01-08이다. 달 더하기는 Temporal이 말일을 맞춘다(01-31 + 1달 = 02-28).
 */
import { Temporal } from "@eatbid/domain";

const KST = "Asia/Seoul";

export type AccountPassLength =
  | { readonly kind: "months"; readonly months: number }
  | { readonly kind: "until"; readonly expiresOn: Temporal.PlainDate };

export type AccountPassTerminationPoint =
  | { readonly kind: "now" }
  | { readonly kind: "months"; readonly months: number }
  | { readonly kind: "on"; readonly expiresOn: Temporal.PlainDate };

export function kstDateOf(instant: Temporal.Instant): Temporal.PlainDate {
  return instant.toZonedDateTimeISO(KST).toPlainDate();
}

export function startOfKstDay(date: Temporal.PlainDate): Temporal.Instant {
  return date.toZonedDateTime({ timeZone: KST }).toInstant();
}

function isBefore(left: Temporal.Instant, right: Temporal.Instant): boolean {
  return Temporal.Instant.compare(left, right) < 0;
}

function later(left: Temporal.Instant, right: Temporal.Instant): Temporal.Instant {
  return isBefore(left, right) ? right : left;
}

export type PassPeriod =
  | { readonly kind: "period"; readonly startsAt: Temporal.Instant; readonly endsAt: Temporal.Instant }
  | { readonly kind: "expiry-before-start" };

/**
 * 새 줄의 기간이다. 살아 있는 이용권이 있으면 그 마지막 끝부터 잇고(옛 만료일 다음 날), 없으면 지금부터다(끝난 계정에 다시 주면 오늘부터).
 * 개월 수는 시작의 KST 날짜에 더한 날 0시가 끝이다. 시작이 0시가 아닌 지금이어도 그날을 첫날로 센다 — 오늘 발급한 1달은 오늘이 첫날이다.
 */
export function nextPassPeriod(input: {
  readonly now: Temporal.Instant;
  readonly liveEndsAt: Temporal.Instant | null;
  readonly length: AccountPassLength;
}): PassPeriod {
  const startsAt = input.liveEndsAt !== null && isBefore(input.now, input.liveEndsAt) ? input.liveEndsAt : input.now;
  const startDate = kstDateOf(startsAt);
  const endsAt = input.length.kind === "months"
    ? startOfKstDay(startDate.add({ months: input.length.months }))
    : startOfKstDay(input.length.expiresOn.add({ days: 1 }));
  if (!isBefore(startsAt, endsAt)) return { kind: "expiry-before-start" };
  return { kind: "period", startsAt, endsAt };
}

/**
 * 줄을 무를 수 있는 기한이다. 오늘 발급한 줄은 만든 날 자정까지, 연장한 줄은 그 기간이 시작되기 전까지다(admin-area §7.1). 둘을 한 규칙으로
 * 쓰면 "만든 날 자정과 시작 시각 가운데 늦은 쪽"이다 — 발급 줄은 시작이 만든 순간이라 자정이 이기고, 미래에 이어 붙인 연장 줄은 시작이 이긴다.
 */
export function cancelDeadline(input: { readonly createdAt: Temporal.Instant; readonly startsAt: Temporal.Instant }): Temporal.Instant {
  return later(startOfKstDay(kstDateOf(input.createdAt).add({ days: 1 })), input.startsAt);
}

export type TerminationCut =
  | { readonly kind: "cut"; readonly at: Temporal.Instant }
  | { readonly kind: "termination-in-past" };

/**
 * 해지가 닫는 시각이다. `now`는 지금, `months`는 오늘의 KST 날짜에 N달을 더한 날 0시, `on`은 그 만료일 다음 날 0시다. 만료일이 오늘보다
 * 앞이면 받지 않는다 — 지난 날로 되감으면 이미 보인 값의 장부가 거짓이 된다.
 */
export function terminationCut(input: { readonly now: Temporal.Instant; readonly point: AccountPassTerminationPoint }): TerminationCut {
  const today = kstDateOf(input.now);
  switch (input.point.kind) {
    case "now":
      return { kind: "cut", at: input.now };
    case "months":
      return { kind: "cut", at: startOfKstDay(today.add({ months: input.point.months })) };
    case "on":
      if (Temporal.PlainDate.compare(input.point.expiresOn, today) < 0) return { kind: "termination-in-past" };
      return { kind: "cut", at: startOfKstDay(input.point.expiresOn.add({ days: 1 })) };
  }
}

/** 해지 뒤 한 줄의 새 끝이다. 시작 전인 줄은 시작 시각으로 잘라 빈 기간이 된다 — 아무 시각도 품지 않고 아무 줄과도 겹치지 않는다. */
export function terminatedEnd(input: { readonly startsAt: Temporal.Instant; readonly cut: Temporal.Instant }): Temporal.Instant {
  return later(input.startsAt, input.cut);
}

/** 시각이 기간 `[시작, 끝)` 안인가. 판정·해지 대상 고르기가 같은 반열림 규칙을 쓴다. */
export function covers(input: { readonly startsAt: Temporal.Instant; readonly endsAt: Temporal.Instant; readonly at: Temporal.Instant }): boolean {
  return !isBefore(input.at, input.startsAt) && isBefore(input.at, input.endsAt);
}
