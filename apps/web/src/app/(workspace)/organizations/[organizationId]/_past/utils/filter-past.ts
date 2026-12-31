/**
 * @module 책임: 지난 공고 조건(기간·하한율)으로 이 학교 공고를 거르고, 그림의 답 숫자(낙찰 값 가운데 · 하한선보다)와 조건 칸 숫자·조건
 * 한 줄 글을 낸다. 그림·산점도·표·내 성적이 같은 거름을 지나게 한다.
 */
import type { AwardPointPeriod } from '@eatbid/contracts/api/v1/analysis';

import { medianOf } from '@/app/(workspace)/organizations/[organizationId]/_utils/decimal';
import type {
  PastRow,
  PastView
} from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';

import { floorGapText } from './floor-gap';

export interface PastConditions {
  readonly period: AwardPointPeriod;
  /** 고른 하한율이다. 하한율을 아는 공고가 하나도 없으면 null이라 하한율로 거르지 않는다. */
  readonly rate: string | null;
}

const PERIOD_TEXT: Record<AwardPointPeriod, string> = { '12m': '1년', '6m': '6달' };

export function periodText(period: AwardPointPeriod): string {
  return PERIOD_TEXT[period];
}

/** 주소의 하한율이 이 학교에 있으면 그것을, 없으면 공고가 가장 많은 하한율을 쓴다. */
export function resolveRate(view: PastView, rate: string | null): string | null {
  return view.rates.find((choice) => choice.value === rate)?.value ?? view.rates[0]?.value ?? null;
}

export function filterPast(view: PastView, conditions: PastConditions): readonly PastRow[] {
  return view.rows.filter(
    (row) =>
      (conditions.period === '12m' || row.recent) &&
      (conditions.rate === null || row.floorRate === conditions.rate)
  );
}

/** 그림에 서는 공고(낙찰이고 하한선과의 차이를 아는 공고)다. */
export function awardedRows(rows: readonly PastRow[]): readonly PastRow[] {
  return rows.filter((row) => row.gapPp !== null);
}

/** 낙찰 값 가운데(하한선 대비 %p) 선의 자리다. 낙찰 공고가 없으면 null이다. */
export function medianGap(rows: readonly PastRow[]): string | null {
  return medianOf(rows.flatMap(({ gapPp }) => (gapPp === null ? [] : [gapPp])));
}

/**
 * 글로 적는 낙찰 값 가운데다. 공고마다 적힌 차이의 가운데라, 공고가 홀수면 그 공고에 적힌 차이와 같다. 끝자리까지 잰 가운데가 0이 아니면 `0.000%p`로
 * 적지 않는다.
 */
export function medianGapText(rows: readonly PastRow[]): string | null {
  return floorGapText({
    gapPp: medianGap(rows),
    shownGapPp: medianOf(
      rows.flatMap(({ shownGapPp }) => (shownGapPp === null ? [] : [shownGapPp]))
    )
  });
}

/** 조건 단추 글 `1년 · 하한율 90%`다. */
export function conditionsText(view: PastView, conditions: PastConditions): string {
  const rate = view.rates.find((choice) => choice.value === conditions.rate);
  return [
    periodText(conditions.period),
    ...(rate === undefined ? [] : [`하한율 ${rate.text}`])
  ].join(' · ');
}
