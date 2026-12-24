/**
 * @module 책임: 결과 화면이 고르는 기간(달 하나·한 해·전체)과 그 기간을 주소 글, 서버에 물을 달 구간, 화면 글로 옮기는 규칙을 소유한다. 여섯 칸이 이 기간
 * 하나를 함께 쓴다.
 */
import { resultPeriodsFirstMonth } from '@eatbid/contracts/api/v1/me';

import type { ResultSpan } from '@/api/account';

import { monthNumber, monthTitle, shiftMonth } from './kst-text';

export type Period =
  | { readonly kind: 'month'; readonly month: string }
  | { readonly kind: 'year'; readonly year: string }
  | { readonly kind: 'all' };

export type PeriodKind = Period['kind'];

const ALL = 'all';
const FIRST_YEAR = resultPeriodsFirstMonth.slice(0, 4);

/** 주소의 글을 기간으로 읽는다. 기록이 시작되기 전이거나 꼴이 틀리면 null이고, 화면은 기본 달을 연다. */
export function parsePeriod(text: string): Period | null {
  if (text === ALL) return { kind: 'all' };
  if (/^\d{4}$/u.test(text)) return text < FIRST_YEAR ? null : { kind: 'year', year: text };
  if (!/^\d{4}-(?:0[1-9]|1[0-2])$/u.test(text) || text < resultPeriodsFirstMonth) return null;
  return { kind: 'month', month: text };
}

export function periodText(period: Period): string {
  switch (period.kind) {
    case 'month':
      return period.month;
    case 'year':
      return period.year;
    case 'all':
      return ALL;
  }
}

/** 아직 오지 않은 달이나 해를 적은 주소는 이번 달, 올해로 읽는다. */
export function withinToday(period: Period, thisMonth: string): Period {
  if (period.kind === 'month' && period.month > thisMonth)
    return { kind: 'month', month: thisMonth };
  const thisYear = thisMonth.slice(0, 4);
  if (period.kind === 'year' && period.year > thisYear) return { kind: 'year', year: thisYear };
  return period;
}

const earlier = (left: string, right: string) => (left < right ? left : right);
const later = (left: string, right: string) => (left > right ? left : right);

/** 서버에 물을 달 구간이다. 기록이 시작된 달보다 앞서지도, 이번 달을 넘지도 않는다. */
export function spanOf(period: Period, thisMonth: string): ResultSpan {
  switch (period.kind) {
    case 'month':
      return { fromMonth: period.month, throughMonth: period.month };
    case 'year':
      return {
        fromMonth: later(`${period.year}-01`, resultPeriodsFirstMonth),
        throughMonth: earlier(`${period.year}-12`, thisMonth)
      };
    case 'all':
      return { fromMonth: resultPeriodsFirstMonth, throughMonth: thisMonth };
  }
}

/** 이번 달까지 열두 달이다. `월별 낙찰`과 기본 달을 고르는 데 쓴다. */
export function recentSpan(thisMonth: string): ResultSpan {
  return { fromMonth: shiftMonth(thisMonth, -11), throughMonth: thisMonth };
}

/** 칸 제목 앞에 붙는 짧은 글이다: `11월`, `2026년`, `전체`. */
export function periodName(period: Period): string {
  switch (period.kind) {
    case 'month':
      return `${monthNumber(period.month)}월`;
    case 'year':
      return `${period.year}년`;
    case 'all':
      return '전체';
  }
}

/** 기간 고르기에 적는 온 글이다: `2026년 11월`, `2026년`, `2017년 12월부터`. */
export function periodTitle(period: Period): string {
  switch (period.kind) {
    case 'month':
      return monthTitle(period.month);
    case 'year':
      return `${period.year}년`;
    case 'all':
      return `${monthTitle(resultPeriodsFirstMonth)}부터`;
  }
}

/** 앞뒤 달이나 해다. 더 갈 수 없으면 null이다. 전체 기간은 옮길 곳이 없다. */
export function stepped(period: Period, step: -1 | 1, thisMonth: string): Period | null {
  switch (period.kind) {
    case 'month': {
      const month = shiftMonth(period.month, step);
      return month < resultPeriodsFirstMonth || month > thisMonth ? null : { kind: 'month', month };
    }
    case 'year': {
      const year = String(Number(period.year) + step);
      return year < FIRST_YEAR || year > thisMonth.slice(0, 4) ? null : { kind: 'year', year };
    }
    case 'all':
      return null;
  }
}

/** 달·해·전체를 바꿀 때 열 기간이다. `month`는 마지막으로 보던 달이라, 연으로 갔다 돌아와도 같은 달이 열린다. */
export function periodOfKind(kind: PeriodKind, current: Period, month: string): Period {
  if (kind === current.kind) return current;
  switch (kind) {
    case 'month':
      return { kind, month };
    case 'year':
      return { kind, year: month.slice(0, 4) };
    case 'all':
      return { kind };
  }
}
