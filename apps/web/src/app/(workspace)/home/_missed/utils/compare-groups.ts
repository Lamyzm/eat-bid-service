/**
 * @module 책임: 내 낙찰과 eatbid 값의 낙찰을 겹쳐 본 세 묶음의 이름·차례·건수를 정한다. 세 건수는 홈이 센 두 낙찰 수에서 나오므로 `내 낙찰 = 내 값만 + 둘 다`,
 * `eatbid 값 = eatbid 값만 + 둘 다`가 늘 맞는다.
 */
import type { ReplayFigures } from './present-missed';

/** 결과 공고 목록의 `compare` 거름과 같은 말이고 주소에도 이대로 남는다. */
export const COMPARE_GROUP_KEYS = ['replay-only', 'mine-only', 'both'] as const;
export type CompareGroupKey = (typeof COMPARE_GROUP_KEYS)[number];
/** 주소에 고른 묶음이 없을 때다. */
export const FIRST_GROUP: CompareGroupKey = 'replay-only';

export interface CompareGroup {
  readonly key: CompareGroupKey;
  readonly name: string;
  readonly count: number;
}

type Figures = Pick<ReplayFigures, 'won' | 'replayWon' | 'replayWonMissed'>;

export function compareGroups({
  won,
  replayWon,
  replayWonMissed
}: Figures): readonly CompareGroup[] {
  const both = replayWon - replayWonMissed;
  return [
    { key: 'replay-only', name: 'eatbid 값만 낙찰', count: replayWonMissed },
    { key: 'mine-only', name: '내 값만 낙찰', count: won - both },
    { key: 'both', name: '둘 다 낙찰', count: both }
  ];
}
