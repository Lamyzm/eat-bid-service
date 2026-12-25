/**
 * @module 책임: `이번 달 낙찰` 칸이 세는 숫자 — 낙찰, 하한 위, 하한미달과 그 합 — 와 칸의 갈래, 날짜마다의 요약 글을 정한다. 결과가 정해지지 않은 공고(유찰·
 * 결과 모름·명단 나오기 전)는 `개찰 N건 중`에 넣지 않고 목록에만 자기 이름으로 보인다.
 */
import type { MyResultDaysOfMonthWire } from '@eatbid/contracts/api/v1/me';
import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';

import { formatCount } from '@/shared/lib/number-format';

import { hasEntered } from '@/app/(workspace)/home/_utils/has-entered';
import { isUnread, type IntakeLane } from '@/app/(workspace)/home/_utils/intake-mark';
import {
  resultParts,
  type NoticeResult,
  type ResultPart
} from '@/app/(workspace)/home/_utils/notices';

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
  return hasEntered(home)
    ? { kind: 'month', figures: NO_FIGURES, days: [] }
    : { kind: 'no-entries' };
}

/**
 * 이번 달 결과를 하나도 읽지 못했는가다. 이때의 0건은 개찰이나 낙찰이 없었다는 뜻이 아니다. 명단을 기다리는 공고는 읽은 결과로 치지 않는다.
 * `unreadLanes`는 소식을 읽지 못한 갈래다.
 */
export function isMonthUnread(
  { thisMonth }: Pick<MyHomeV2Response, 'thisMonth'>,
  unreadLanes: readonly IntakeLane[]
): boolean {
  const { entered, rosterPending } = thisMonth.kind === 'rows' ? thisMonth.figures : NO_FIGURES;
  return isUnread(entered - rosterPending, 'results', unreadLanes);
}

export function figuresParts(figures: ResultFigures): readonly ResultPart[] {
  const counts: Readonly<Record<NoticeResult, number>> = {
    won: figures.won,
    'above-floor': figures.aboveFloor,
    'below-floor': figures.belowFloor,
    failed: figures.failed,
    'roster-pending': figures.rosterPending,
    unknown: figures.unknown
  };
  return resultParts((result) => counts[result]);
}

/** `낙찰 1건, 하한 위 3건, 유찰 1건`. */
export function figuresSummary(figures: ResultFigures): string {
  return figuresParts(figures)
    .map(({ text }) => text)
    .join(', ');
}

/** 칸의 숫자 아래 글이다. 개찰했지만 결과가 정해진 공고가 아직 없으면 어떤 상태인지 말한다. */
export function monthCaption(figures: ResultFigures): string {
  const opened = openedCount(figures);
  if (opened > 0) return `개찰 ${formatCount(opened)} 중`;
  return hasNotices(figures) ? figuresSummary(figures) : '이번 달은 아직 개찰된 공고가 없어요';
}

/** 달력 위의 달 합계다: `개찰 394건 중`, `낙찰 27건`. 날짜마다의 숫자를 더하므로 달력과 어긋나지 않는다. */
export function monthTotal(days: MonthDays): { readonly opened: number; readonly won: number } {
  return {
    opened: days.reduce((sum, { figures }) => sum + openedCount(figures), 0),
    won: days.reduce((sum, { figures }) => sum + figures.won, 0)
  };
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
