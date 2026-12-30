/**
 * @module 책임: 접은 이번 달 칸의 막대 — 개찰한 날마다 낙찰 건수 — 를 정한다. 넣은 공고가 개찰된 날만 세우므로 주말과 쉬는 날이 빈자리로 남지 않고, 낙찰이 없던
 * 날도 자리를 지켜 0건으로 보인다.
 */
import { hasNotices, type MonthDays } from './month-results';

export interface DayBar {
  readonly day: string;
  readonly date: number;
  readonly won: number;
  /** 가장 많이 낙찰한 날을 1로 본 높이다. */
  readonly share: number;
}

export function dayBars(days: MonthDays): readonly DayBar[] {
  const opened = days.filter(({ figures }) => hasNotices(figures));
  const most = Math.max(1, ...opened.map(({ figures }) => figures.won));
  return opened.map(({ day, figures: { won } }) => ({
    day,
    date: Number(day.slice(8)),
    won,
    share: won / most
  }));
}

/** 읽기 도구에 주는 막대의 내용이다: `3일 2건, 9일 1건`. 낙찰이 없으면 null이다 — 칸의 숫자가 이미 0건이라고 말한다. */
export function dayBarsText(bars: readonly DayBar[]): string | null {
  const won = bars.filter((bar) => bar.won > 0);
  return won.length === 0 ? null : won.map((bar) => `${bar.date}일 ${bar.won}건`).join(', ');
}
