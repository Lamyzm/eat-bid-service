/**
 * @module 책임: 학교 상세가 보이는 시각 글(`11-19`·`10:00`)과 그림 가로축(밀리초·달 눈금)을 UTC instant에서 KST 한 규칙으로 만든다.
 */
import { Temporal } from '@eatbid/domain';

const KST = 'Asia/Seoul';

function zoned(instant: string): Temporal.ZonedDateTime {
  return Temporal.Instant.from(instant).toZonedDateTimeISO(KST);
}

const two = (value: number) => String(value).padStart(2, '0');

/** 표의 개찰일 `11-19`다. 해는 머리의 기간 글이 말한다. */
export function kstMonthDayShort(instant: string): string {
  const at = zoned(instant);
  return `${two(at.month)}-${two(at.day)}`;
}

export function kstClock(instant: string): string {
  const at = zoned(instant);
  return `${two(at.hour)}:${two(at.minute)}`;
}

/** 1970년부터 잰 밀리초다. 그림 가로축 좌표로만 쓴다. */
export function epochMilliseconds(instant: string): number {
  return Temporal.Instant.from(instant).epochMilliseconds;
}

/** `instant`가 `asOf`보다 앞서 `months`달 안인가. 달 경계는 KST 날짜 기준이다(지역 점의 기간과 같은 셈). */
export function withinMonths(instant: string, asOf: string, months: number): boolean {
  const from = zoned(asOf).toPlainDate().subtract({ months });
  return Temporal.PlainDate.compare(zoned(instant).toPlainDate(), from) > 0;
}

/** 축 시작(`months`달 전 KST 자정)과 끝(`asOf`)의 밀리초다. */
export function windowMilliseconds(
  asOf: string,
  months: number
): { readonly from: number; readonly to: number } {
  const start = zoned(asOf).toPlainDate().subtract({ months }).toZonedDateTime(KST);
  return { from: start.epochMilliseconds, to: epochMilliseconds(asOf) };
}

/** KST 달(`2026-01`) 첫날 자정의 밀리초다. 장부 창의 시작을 그림 축의 왼쪽 끝으로 쓴다. */
export function monthStartMilliseconds(month: string): number {
  return Temporal.PlainYearMonth.from(month).toPlainDate({ day: 1 }).toZonedDateTime(KST)
    .epochMilliseconds;
}

/** 축 눈금이 놓일 달 첫날들(KST)이다. 글은 `N월`, 1월이면 `YY년 1월`이다. */
export function monthTicks(
  asOf: string,
  months: number
): readonly { readonly at: number; readonly label: string }[] {
  const end = zoned(asOf).toPlainDate();
  const ticks: { at: number; label: string }[] = [];
  let month = end.subtract({ months }).toPlainYearMonth().add({ months: 1 });
  while (Temporal.PlainYearMonth.compare(month, end.toPlainYearMonth()) <= 0) {
    ticks.push({
      at: month.toPlainDate({ day: 1 }).toZonedDateTime(KST).epochMilliseconds,
      label: month.month === 1 ? `${String(month.year).slice(2)}년 1월` : `${month.month}월`
    });
    month = month.add({ months: 1 });
  }
  return ticks;
}
