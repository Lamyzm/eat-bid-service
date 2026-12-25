/**
 * @module 책임: 다시 보기로 열 수 있는 공고인지와, 앞뒤 공고로 넘길 차례를 정한다. 예정가격과 하한을 알고 그림의 눈금에 드는 결과만 연다(PDR-0040 결정 8·11).
 */
import { fitsReplayScale } from '@/entities/notice/utils/replay-scale';

import type { DayItem, DayView, HiddenItem } from './day-view';
import type { OpeningNotice } from './opening-notice';

export type ReplayItem = DayItem | HiddenItem;

export function isReplayable({ standing, floor, source }: OpeningNotice): boolean {
  if (standing === 'drawn') return true;
  if (standing !== 'unknown' && standing !== 'other-rate') return false;
  if (floor === null || source.floorRate === null) return false;
  const floorRate = Number(source.floorRate);
  // 하한은 예정가격에 하한율을 곱한 값이라, 하한 %를 하한율로 나누면 예정가격이 기초금액의 몇 배인지 나온다.
  return fitsReplayScale({ floorRate, planned: floor.percent / floorRate });
}

/** 그림의 왼쪽 공고부터이고, 그림에 없는 결과는 맨 뒤다. */
export function replayItems({ items, hidden }: DayView): readonly ReplayItem[] {
  return [
    ...items,
    ...hidden.flatMap((bundle) => bundle.items.filter(({ notice }) => isReplayable(notice)))
  ];
}
