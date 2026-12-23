/**
 * @module 책임: `이번 달 낙찰` 칸이 세는 숫자 — 낙찰, 하한 위, 하한미달과 그 합 — 와 칸의 갈래, 날짜마다의 요약 글을 정한다. 결과가 정해지지 않은 공고(유찰·
 * 결과 모름·명단 나오기 전)는 `개찰 N건 중`에 넣지 않고 목록에만 자기 이름으로 보인다.
 */
import type { MyResultDaysOfMonthWire } from '@eatbid/contracts/api/v1/me';
import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';

import { formatCount } from '@/shared/lib/number-format';

export type ResultFigures = MyResultDaysOfMonthWire['days'][number]['figures'];
export type MonthDays = MyResultDaysOfMonthWire['days'];

const NO_FIGURES: ResultFigures = {
  entered: 0,
  won: 0,
  aboveFloor: 0,
  belowFloor: 0,
  failed: 0,
  unknown: 0,
  rosterPending: 0,
  replay: { kind: 'none' }
};

/** 화면의 `개찰 N건`이다. */
export function openedCount(figures: ResultFigures): number {
  return figures.won + figures.aboveFloor + figures.belowFloor;
}

export type ResultsView =
  | { readonly kind: 'no-business' }
  | { readonly kind: 'no-entries' }
  | { readonly kind: 'month'; readonly figures: ResultFigures; readonly days: MonthDays };

/** 이번 달 개찰이 없어도 지난 기록이 있으면 `0건`을 보이고 펼치게 둔다 — 지난달 결과를 볼 길이 이 칸이다. */
export function resultsView(home: MyHomeV2Response): ResultsView {
  if (home.businesses.length === 0) return { kind: 'no-business' };
  if (home.thisMonth.kind === 'rows')
    return { kind: 'month', figures: home.thisMonth.figures, days: home.thisMonth.days };
  if (home.replayWins.kind === 'counted') return { kind: 'month', figures: NO_FIGURES, days: [] };
  return { kind: 'no-entries' };
}

/** `낙찰 1건, 하한 위 3건, 하한미달 6건`. 0건인 결과는 뺀다. */
export function figuresSummary(figures: ResultFigures): string {
  const parts: readonly (readonly [string, number])[] = [
    ['낙찰', figures.won],
    ['하한 위', figures.aboveFloor],
    ['하한미달', figures.belowFloor],
    ['유찰', figures.failed],
    ['결과 모름', figures.unknown],
    ['명단 나오기 전', figures.rosterPending]
  ];
  return parts
    .filter(([, count]) => count > 0)
    .map(([label, count]) => `${label} ${formatCount(count)}`)
    .join(', ');
}

/** 그날 볼 것이 있는가다. 결과가 정해지지 않은 공고만 있어도 목록에는 보인다. */
export function hasNotices(figures: ResultFigures): boolean {
  return figures.entered > 0;
}

/** 달을 옮긴 뒤 처음 고를 날이다. 가장 늦은 낙찰 날, 낙찰이 없으면 가장 늦은 개찰 날이다. */
export function landingDay(days: MonthDays): string | null {
  const listed = days.filter((entry) => hasNotices(entry.figures));
  return (listed.findLast((entry) => entry.figures.won > 0) ?? listed.at(-1))?.day ?? null;
}
