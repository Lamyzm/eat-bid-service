/**
 * @module 책임: 투찰률 그래프 범례 항목(표지·이름·점 수)을 고른다. 그 보기에 점이 0인 항목은 숨기고, 하한미달 라벨을 접었을 때는
 * 가장 깊은 하한미달을 범례 한 줄에 싣는다.
 */
import { belowFloorText, type Milli } from './rate-values';

export type LegendMark = 'winning' | 'mine' | 'mine-won' | 'submitted' | 'below' | 'floor';

export type LegendItem = {
  readonly mark: LegendMark;
  readonly name: string;
  /** `12점`. 셀 수 없는 표지(하한선)는 null이다. */
  readonly count: string | null;
  /** 하한미달을 범례로 접었을 때의 `가장 깊은 곳 하한보다 N%p 아래`다. */
  readonly deepest: { readonly lead: string; readonly value: string } | null;
};

export type LegendCounts = {
  readonly form: 'notice-points' | 'month-averages';
  readonly winning: number;
  readonly mine: number;
  readonly mineWon: number;
  readonly submitted: number;
  readonly below: number;
  readonly hasFloorMarks: boolean;
  /** 하한미달 점별 라벨을 범례로 접었으면 가장 깊은 거리다. */
  readonly foldedDeepest: Milli | null;
};

function item(mark: LegendMark, name: string, count: number): LegendItem {
  return { mark, name, count: `${count}점`, deepest: null };
}

export function legendItems(counts: LegendCounts): readonly LegendItem[] {
  const items: LegendItem[] = [];
  if (counts.form === 'notice-points') {
    if (counts.winning > 0) items.push(item('winning', '낙찰 투찰률 · 공고 하나', counts.winning));
    if (counts.mine > 0) items.push(item('mine', '내가 넣은 값 · 공고 하나', counts.mine));
    if (counts.mineWon > 0) items.push(item('mine-won', '내가 넣은 값 낙찰', counts.mineWon));
  } else if (counts.submitted > 0) {
    items.push(item('submitted', '넣은 공고 하나', counts.submitted));
  }
  if (counts.below > 0) {
    items.push({
      ...item('below', '하한미달', counts.below),
      deepest:
        counts.foldedDeepest === null
          ? null
          : { lead: '가장 깊은 곳', value: belowFloorText(counts.foldedDeepest) }
    });
  }
  if (counts.form === 'notice-points' && counts.hasFloorMarks)
    items.push({ mark: 'floor', name: '하한선 · 공고마다', count: null, deepest: null });
  return items;
}
