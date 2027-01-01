/**
 * @module 책임: 펼친 지난 낙찰의 그림 하나 — 지난 공고와 `이번` 열, 켠 줄, 고른 열, 보는 방식 — 를 묶고, 그림과 값표가 함께 쓰는 축과 열 수를 셈한다.
 */
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

import { drawNow, nowSpan, type DrawnNow, type NowColumn } from './now-column';
import { OWN_GROUP, ownKey, type PastLine } from './past-lines';
import { pastScale, type PastScale } from './past-scale';

export interface PastPicture {
  readonly rounds: readonly Round[];
  /** 명단이 나오기 전의 이 공고다. 지난 공고의 오른쪽에 한 열로 선다. */
  readonly now: NowColumn | null;
  readonly lines: readonly PastLine[];
  /** 고른 열이다. 이번 열은 지난 공고의 수와 같은 번호다. */
  readonly active: number;
  readonly compare: boolean;
  readonly offset: boolean;
  readonly joined: boolean;
}

export function columnCount({ rounds, now }: Pick<PastPicture, 'rounds' | 'now'>): number {
  return rounds.length + (now === null ? 0 : 1);
}

export function pictureScale(
  { rounds, now, compare, offset }: Pick<PastPicture, 'rounds' | 'now' | 'compare' | 'offset'>,
  height: number
): PastScale {
  return pastScale({
    rounds,
    height,
    offset,
    wide: compare,
    // 줄을 꺼도 축은 그대로여야 점이 오르내리지 않는다.
    also: now === null ? [] : nowSpan(now)
  });
}

/** 켠 줄의 값만 남긴다. 줄이 없는 값은 끌 수 없어 늘 보인다. */
export function drawnNow(now: NowColumn, lines: readonly PastLine[]): DrawnNow {
  const stateOf = (key: string) => lines.find((line) => line.key === key)?.on;
  return drawNow(now, {
    isOn: (key) => stateOf(key) ?? true,
    isOwnOn: (party) =>
      (party === null ? undefined : stateOf(ownKey(party))) ?? stateOf(OWN_GROUP) ?? true
  });
}
