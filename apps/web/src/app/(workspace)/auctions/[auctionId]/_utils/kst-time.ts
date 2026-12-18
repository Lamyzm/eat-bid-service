/**
 * @module 책임: 공고 상세가 보이는 시각 글(`11월 23일`·`10:00`·`11월 23일 10:00`)과 KST 날짜 열쇠를 UTC instant에서 한 규칙으로 만든다.
 */
import { Temporal } from '@eatbid/domain';

function zoned(instant: string): Temporal.ZonedDateTime {
  return Temporal.Instant.from(instant).toZonedDateTimeISO('Asia/Seoul');
}

export function kstMonthDay(instant: string): string {
  const at = zoned(instant);
  return `${at.month}월 ${at.day}일`;
}

export function kstClock(instant: string): string {
  const at = zoned(instant);
  return `${String(at.hour).padStart(2, '0')}:${String(at.minute).padStart(2, '0')}`;
}

/** 그림 가로축 좌표(1970년부터 밀리초)의 KST 시각 글(`16:00`)이다. */
export function kstClockOfEpoch(epochMilliseconds: number): string {
  return kstClock(Temporal.Instant.fromEpochMilliseconds(epochMilliseconds).toString());
}

export function kstMonthDayClock(instant: string): string {
  return `${kstMonthDay(instant)} ${kstClock(instant)}`;
}

/** KST 달력일(`2026-11-23`)이다. 같은 날 공고를 묶는 열쇠이고 화면 글이 아니다. */
export function kstDate(instant: string): string {
  return zoned(instant).toPlainDate().toString();
}

/** 1970년부터 잰 밀리초다. 그림 가로축 좌표로만 쓴다. */
export function epochMilliseconds(instant: string): number {
  return Temporal.Instant.from(instant).epochMilliseconds;
}

/** `instant`가 `asOf`보다 앞서 `months`달 안인가. 달 경계는 KST 날짜 기준이다(지역 점의 기간과 같은 셈). */
export function withinMonths(instant: string, asOf: string, months: number): boolean {
  const from = zoned(asOf).toPlainDate().subtract({ months });
  const day = zoned(instant).toPlainDate();
  return (
    Temporal.PlainDate.compare(day, from) > 0 &&
    Temporal.Instant.compare(Temporal.Instant.from(instant), Temporal.Instant.from(asOf)) <= 0
  );
}

/** 축 시작(`months`달 전 KST 자정 뒤)과 끝(`asOf`)의 밀리초다. */
export function windowMilliseconds(
  asOf: string,
  months: number
): { readonly from: number; readonly to: number } {
  const start = zoned(asOf).toPlainDate().subtract({ months }).toZonedDateTime('Asia/Seoul');
  return { from: start.epochMilliseconds, to: epochMilliseconds(asOf) };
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
    const at = month.toPlainDate({ day: 1 }).toZonedDateTime('Asia/Seoul').epochMilliseconds;
    ticks.push({
      at,
      label: month.month === 1 ? `${String(month.year).slice(2)}년 1월` : `${month.month}월`
    });
    month = month.add({ months: 1 });
  }
  return ticks;
}
