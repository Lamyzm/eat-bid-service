/**
 * @module 책임: 지난 낙찰 조건(기간·하한율·기초금액)으로 이 학교 줄을 거르고, 걸린 줄의 건수·낙찰 값 가운데(하한선 대비 %p)와 조건 한 줄 글을
 * 낸다. 그림 머리의 답 숫자와 표·조건 칸 숫자가 같은 거름을 지나게 한다.
 */
import type { AwardPointCondition, AwardPointPeriod } from '@eatbid/contracts/api/v1/analysis';

import { formatCount } from '@/shared/lib/number-format';

import { medianOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/decimal';
import type { PastAwardsView, PastRow } from './past-view';

export interface PastConditions {
  readonly period: AwardPointPeriod;
  readonly off: readonly AwardPointCondition[];
}

const PERIOD_TEXT: Record<AwardPointPeriod, string> = { '12m': '1년', '6m': '6달' };

export function periodText(period: AwardPointPeriod): string {
  return PERIOD_TEXT[period];
}

function passes(row: PastRow, conditions: PastConditions, view: PastAwardsView): boolean {
  if (conditions.period === '6m' && !row.recent) return false;
  // 하한율을 모르는 공고는 하한율 조건을 걸 수 없어 조건 칸이 없고, 그러면 그 조건은 거르지 않는다.
  if (view.floorRate !== null && !conditions.off.includes('floor-rate') && !row.sameFloorRate)
    return false;
  if (!conditions.off.includes('base-amount') && !row.nearBase) return false;
  return true;
}

export function filterPast(view: PastAwardsView, conditions: PastConditions): readonly PastRow[] {
  return view.rows.filter((row) => passes(row, conditions, view));
}

/** 그 조건 하나만 뒤집었을 때 남는 건수다(조건 판 칸 옆 숫자, PDR-0032 결정 13). */
export function countIfToggled(
  view: PastAwardsView,
  conditions: PastConditions,
  condition: AwardPointCondition
): number {
  const off = conditions.off.includes(condition)
    ? conditions.off.filter((item) => item !== condition)
    : [...conditions.off, condition];
  return filterPast(view, { ...conditions, off }).length;
}

export function countForPeriod(
  view: PastAwardsView,
  conditions: PastConditions,
  period: AwardPointPeriod
): number {
  return filterPast(view, { ...conditions, period }).length;
}

/** 낙찰 값 가운데(하한선 대비 %p)다. 이 공고 줄은 답에 넣지 않는다 — 개찰 뒤 그림이 이 공고를 따로 짚는다. */
export function medianGap(rows: readonly PastRow[]): string | null {
  return medianOf(rows.filter((row) => !row.isThis).map((row) => row.gapPp));
}

/** 조건 단추 글 `1년 · 하한율 90% · 기초금액 비슷한 공고`다. 끈 조건은 빠진다. */
export function conditionsText(view: PastAwardsView, conditions: PastConditions): string {
  const parts = [periodText(conditions.period)];
  if (view.floorRateText !== null && !conditions.off.includes('floor-rate'))
    parts.push(`하한율 ${view.floorRateText}`);
  if (!conditions.off.includes('base-amount')) parts.push('기초금액 비슷한 공고');
  return parts.join(' · ');
}

export function pastCountText(rows: readonly PastRow[]): string {
  return `공고 ${formatCount(rows.filter((row) => !row.isThis).length)}`;
}
