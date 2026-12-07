/**
 * @module 책임: 결과 화면의 보는 기간(이번 달·하루)을 주소와 오늘(KST)에서 정하고, 앞뒤로 옮기는 주소·지난 14일 칸·장부를 읽을
 * 달 창을 만든다.
 *
 * 장부는 언제나 오늘이 든 달까지 12달을 읽는다. 위 3개월 성적이 그 창에서 "계산된 달 수"를 세야 하고, 보는 기간은 그 창 안에서만
 * 옮긴다 — 창 밖으로 옮기면 빈 목록이 "개찰 없음"처럼 보인다.
 */
import { Temporal } from '@eatbid/domain';

import { buildResultRoute, type ResultRoute, type ResultSearch } from '@/app/(workspace)/today/_utils/result-search';

const KST = 'Asia/Seoul';
const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'] as const;
const WINDOW_MONTHS = 12;
const STRIP_DAYS = 14;

export interface DayCell {
  readonly day: string;
  readonly dayText: string;
  readonly weekday: string;
  readonly count: number;
  readonly today: boolean;
  readonly selected: boolean;
  readonly href: ResultRoute;
}

export interface PeriodView {
  readonly unit: 'month' | 'day';
  /** 기간 막대 가운데 제목이다. */
  readonly label: string;
  /** 사업장 칸 왼쪽 "N월 전체 공고"의 앞말이다. */
  readonly scopeText: string;
  readonly prev: ResultRoute | null;
  readonly next: ResultRoute | null;
  readonly monthHref: ResultRoute;
  readonly dayHref: ResultRoute;
  /** 하루 보기에서만 있다. */
  readonly days: readonly DayCell[] | null;
  /** 고른 달(`2026-12`) 또는 고른 날(`2026-12-07`)이다. 줄을 고를 때 개찰 KST 날짜의 앞머리와 견준다. */
  readonly key: string;
}

/** 장부를 읽을 개찰 KST 달 창이다. 오늘이 든 달까지 12달이다. */
export function ledgerWindow(today: string): {
  readonly fromMonth: string;
  readonly throughMonth: string;
} {
  const month = Temporal.PlainDate.from(today).toPlainYearMonth();
  return {
    fromMonth: month.subtract({ months: WINDOW_MONTHS - 1 }).toString(),
    throughMonth: month.toString()
  };
}

/** 개찰 시각의 KST 날짜(`2026-12-07`)다. */
export function kstDay(openedAt: string): string {
  return Temporal.Instant.from(openedAt).toZonedDateTimeISO(KST).toPlainDate().toString();
}

function parseMonth(text: string | null): Temporal.PlainYearMonth | null {
  if (text === null || !/^\d{4}-\d{2}$/.test(text)) return null;
  try {
    return Temporal.PlainYearMonth.from(text);
  } catch {
    return null;
  }
}

function parseDay(text: string | null): Temporal.PlainDate | null {
  if (text === null || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  try {
    return Temporal.PlainDate.from(text);
  } catch {
    return null;
  }
}

function monthText(month: Temporal.PlainYearMonth, today: Temporal.PlainDate): string {
  return month.year === today.year ? `${month.month}월` : `${month.year}년 ${month.month}월`;
}

function dayLabel(day: Temporal.PlainDate): string {
  return `${day.month}월 ${day.day}일 ${WEEKDAYS[day.dayOfWeek - 1]}요일`;
}

function monthPeriod(
  search: ResultSearch,
  today: Temporal.PlainDate,
  first: Temporal.PlainYearMonth
): PeriodView {
  const last = today.toPlainYearMonth();
  const asked = parseMonth(search.month);
  const month =
    asked === null ||
    Temporal.PlainYearMonth.compare(asked, last) > 0 ||
    Temporal.PlainYearMonth.compare(asked, first) < 0
      ? last
      : asked;
  const route = (target: Temporal.PlainYearMonth) =>
    buildResultRoute({ unit: 'month', month: target.equals(last) ? null : target.toString() });
  return {
    unit: 'month',
    label: `${month.year}년 ${month.month}월`,
    scopeText: monthText(month, today),
    prev: month.equals(first) ? null : route(month.subtract({ months: 1 })),
    next: month.equals(last) ? null : route(month.add({ months: 1 })),
    monthHref: route(month),
    dayHref: buildResultRoute({ unit: 'day' }),
    days: null,
    key: month.toString()
  };
}

function dayPeriod(
  search: ResultSearch,
  today: Temporal.PlainDate,
  first: Temporal.PlainDate,
  countsByDay: ReadonlyMap<string, number>
): PeriodView {
  const asked = parseDay(search.day);
  const day =
    asked === null ||
    Temporal.PlainDate.compare(asked, today) > 0 ||
    Temporal.PlainDate.compare(asked, first) < 0
      ? today
      : asked;
  const route = (target: Temporal.PlainDate) =>
    buildResultRoute({ unit: 'day', day: target.equals(today) ? null : target.toString() });
  // 14일 칸은 오늘에서 끝난다. 고른 날이 그보다 앞이면 고른 날에서 끝나게 옮긴다 — 눌린 칸 없이 "없음"만 늘어서지 않게 한다.
  const stripEnd =
    Temporal.PlainDate.compare(day, today.subtract({ days: STRIP_DAYS - 1 })) < 0 ? day : today;
  const days = Array.from({ length: STRIP_DAYS }, (_unused, index) => {
    const cell = stripEnd.subtract({ days: STRIP_DAYS - 1 - index });
    const key = cell.toString();
    return {
      day: key,
      dayText: `${cell.day}일`,
      weekday: WEEKDAYS[cell.dayOfWeek - 1] ?? '',
      count: countsByDay.get(key) ?? 0,
      today: cell.equals(today),
      selected: cell.equals(day),
      href: route(cell)
    };
  });
  return {
    unit: 'day',
    label: dayLabel(day),
    scopeText: day.equals(today) ? '오늘' : `${day.month}월 ${day.day}일`,
    prev: day.equals(first) ? null : route(day.subtract({ days: 1 })),
    next: day.equals(today) ? null : route(day.add({ days: 1 })),
    monthHref: buildResultRoute({
      unit: 'month',
      month: day.toPlainYearMonth().equals(today.toPlainYearMonth())
        ? null
        : day.toPlainYearMonth().toString()
    }),
    dayHref: route(day),
    days,
    key: day.toString()
  };
}

/**
 * 고른 기간을 정한다. 주소의 달·날이 창 밖이거나 꼴이 틀리면 오늘이 든 달·오늘로 연다 — 손으로 고친 주소 하나로 화면 전체를
 * 막지 않는다. `countsByDay`는 날마다 개찰한 공고 수(사업장을 겹쳐 세지 않음)다.
 */
export function presentPeriod(
  search: ResultSearch,
  todayText: string,
  countsByDay: ReadonlyMap<string, number>
): PeriodView {
  const today = Temporal.PlainDate.from(todayText);
  const firstMonth = Temporal.PlainYearMonth.from(ledgerWindow(todayText).fromMonth);
  if (search.unit === 'day')
    return dayPeriod(search, today, firstMonth.toPlainDate({ day: 1 }), countsByDay);
  return monthPeriod(search, today, firstMonth);
}

/** 개찰 KST 날짜가 고른 기간에 드는가. 달 보기면 앞 일곱 글자(`2026-12`)를 견준다. */
export function inPeriod(day: string, period: PeriodView): boolean {
  return period.unit === 'month' ? day.slice(0, 7) === period.key : day === period.key;
}
