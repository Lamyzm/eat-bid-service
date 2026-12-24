/** @module 책임: 기간을 고르는 달력의 셈 — 고를 수 있는 달, 한 달의 주마다 날짜, 두 번 눌러 정하는 기간 — 을 갖는다. 날짜는 KST 달력일 글이다. */
import { kstDateDays, kstDateTextOfDays } from '@/shared/lib/instant-clock';

import { CALENDAR_DAYS, type DayRange } from './condition';

export function firstDay(today: string): string {
  return kstDateTextOfDays(kstDateDays(today) - CALENDAR_DAYS);
}

/** 고를 수 있는 달(`2026-11`)이다. 오래된 달부터다. */
export function calendarMonths(today: string): readonly string[] {
  const last = today.slice(0, 7);
  const months: string[] = [];
  for (let month = firstDay(today).slice(0, 7); month <= last; month = nextMonth(month))
    months.push(month);
  return months;
}

function nextMonth(month: string): string {
  const year = Number(month.slice(0, 4));
  const number = Number(month.slice(5));
  return number === 12 ? `${year + 1}-01` : `${year}-${String(number + 1).padStart(2, '0')}`;
}

/** 일요일부터 늘어선 여섯 주다. 그 달이 아닌 자리는 null이고, 주 수가 같아 달을 넘겨도 높이가 그대로다. */
export function weeksOf(month: string): readonly (readonly (string | null)[])[] {
  const start = kstDateDays(`${month}-01`);
  const length = kstDateDays(`${nextMonth(month)}-01`) - start;
  // 1970-01-01은 목요일이다.
  const lead = (start + 4) % 7;
  return Array.from({ length: 6 }, (_, week) =>
    Array.from({ length: 7 }, (__, weekday) => {
      const day = week * 7 + weekday - lead;
      return day < 0 || day >= length ? null : kstDateTextOfDays(start + day);
    })
  );
}

/** 두 날을 앞뒤 가리지 않고 기간으로 만든다. */
export function spanOf(left: string, right: string): DayRange {
  return left <= right ? { from: left, to: right } : { from: right, to: left };
}
