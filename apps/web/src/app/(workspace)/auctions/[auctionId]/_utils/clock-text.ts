/** @module 책임: 공고 상세의 날짜 글(`11월 20일`, `25년 11월 20일`, `11.20`, `11:20`)을 계약 시각에서 한 꼴로 만든다. */
import {
  instantMilliseconds,
  kstDateDays,
  kstDateTextOf,
  kstMonthDayOf,
  kstTimeOf
} from '@/shared/lib/instant-clock';

const WEEKDAYS = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'] as const;

export function monthDayText(instant: string): string {
  return kstMonthDayOf(instantMilliseconds(instant));
}

export function clockText(instant: string): string {
  const { hour, minute } = kstTimeOf(instantMilliseconds(instant));
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function weekdayText(instant: string): string {
  // 1970-01-01은 목요일이다.
  return WEEKDAYS[(kstDateDays(kstDateTextOf(instantMilliseconds(instant))) + 4) % 7] ?? '';
}

/** `11.20` */
export function dotDayOf(instant: string): string {
  const [, month, day] = kstDateTextOf(instantMilliseconds(instant)).split('-');
  return `${Number(month)}.${Number(day)}`;
}

/** 견줄 시각보다 앞선 해면 해를 붙인다(`25년 6월 14일`). 견줄 시각은 `rounds-window`의 `yearBasis`가 정한다. */
export function datedText(instant: string, basis: string | undefined): string {
  const day = monthDayText(instant);
  return isPastYear(instant, basis) ? `${yearText(instant).slice(2)}년 ${day}` : day;
}

/** `25년 11월 20일 목요일 11:00` */
export function dayClockText(instant: string, basis: string | undefined): string {
  return `${datedText(instant, basis)} ${weekdayText(instant)} ${clockText(instant)}`;
}

/** `datedText`가 들어가지 않는 좁은 자리의 글이다(`25.6.14`). */
export function narrowDatedText(instant: string, basis: string | undefined): string {
  return isPastYear(instant, basis) ? dotDateOf(instant) : monthDayText(instant);
}

/** 고른 공고의 날짜다. 여러 해의 공고가 함께 있으면 해를 붙인다(`25.11.20`). */
export function pickedDayText(instant: string, year: boolean): string {
  return year ? dotDateOf(instant) : monthDayText(instant);
}

/** 앞으로 개찰할 공고는 해가 바뀌어도 해를 붙이지 않는다. */
function isPastYear(instant: string, basis: string | undefined): boolean {
  return basis !== undefined && yearText(instant) < yearText(basis);
}

/** `2026` */
export function yearText(instant: string): string {
  return kstDateTextOf(instantMilliseconds(instant)).slice(0, 4);
}

/** `2025년 9월` */
export function yearMonthText(instant: string): string {
  const [year = '', month] = kstDateTextOf(instantMilliseconds(instant)).split('-');
  return `${year}년 ${Number(month)}월`;
}

/** `26.11.20` */
export function dotDate(date: string): string {
  const [year = '', month, day] = date.split('-');
  return `${year.slice(2)}.${Number(month)}.${Number(day)}`;
}

export function dotDateOf(instant: string): string {
  return dotDate(kstDateTextOf(instantMilliseconds(instant)));
}
