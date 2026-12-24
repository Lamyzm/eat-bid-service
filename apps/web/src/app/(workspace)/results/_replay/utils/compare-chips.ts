/** @module 책임: 결과가 달라진 공고를 거르는 칩 셋의 이름과 건수를 정한다. 건수는 값 방식 집계에서 나와 칩을 바꿔도 다시 읽지 않는다. */
import type { ValueMethodFiguresWire } from '@eatbid/contracts/api/v1/me';

import type { COMPARES } from '@/app/(workspace)/results/_utils/board-search';

export type Compare = (typeof COMPARES)[number];

export interface CompareChip {
  readonly value: Compare;
  readonly label: string;
  /** 새 기간의 수를 받는 동안 null이다. */
  readonly count: number | null;
}

type Figures = Pick<ValueMethodFiguresWire, 'won' | 'replayWon' | 'replayWonMissed'>;

export function compareChips(figures: Figures | null): readonly CompareChip[] {
  const both = figures && figures.replayWon - figures.replayWonMissed;
  return [
    { value: 'replay-only', label: 'eatbid 값만 낙찰', count: figures && figures.replayWonMissed },
    {
      value: 'mine-only',
      label: '내 값만 낙찰',
      count: figures && both !== null ? figures.won - both : null
    },
    { value: 'both', label: '둘 다 낙찰', count: both }
  ];
}

/** 직접 고른 칩은 비어 있어도 그대로 연다. 고르지 않았으면 공고가 있는 첫 칩이다. */
export function openCompare(chips: readonly CompareChip[], asked: Compare | null): Compare {
  return asked ?? chips.find(({ count }) => (count ?? 0) > 0)?.value ?? 'replay-only';
}
