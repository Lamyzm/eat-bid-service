/** @module 책임: 한 기간에서 내 값과 고른 방식의 값 가운데 어느 한쪽만 낙찰인 공고를 센다. */
import type { ValueMethodFiguresWire } from '@eatbid/contracts/api/v1/me';

export function differingCount({
  won,
  replayWon,
  replayWonMissed
}: Pick<ValueMethodFiguresWire, 'won' | 'replayWon' | 'replayWonMissed'>): number {
  return replayWonMissed + won - (replayWon - replayWonMissed);
}
