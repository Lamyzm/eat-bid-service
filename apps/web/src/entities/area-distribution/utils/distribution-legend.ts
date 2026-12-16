/**
 * @module 책임: 지역 낙찰 값 그림(분포 막대·누적 곡선)의 그림 안 범례 글 — 줄(낙찰 값·내 값·가운데)의 기본 값과, 짚은 막대·마디·내 점의
 * 값 — 을 표시 모델에서 낸다. 두 보기는 같은 줄 수라 보기를 바꿔도 범례가 비운 높이가 같다(screen-system §9.6).
 */
import { formatCount, formatPercentPointDelta } from '@/shared/lib/number-format';
import type { PlotLegendEntry, PlotLegendRow } from '@/shared/ui/plot/plot-legend-layout';

import { type CumulativeStep, shareText } from './cumulative-view';
import type { DistributionMark, DistributionView } from './distribution-view';

export type AreaLegendId = 'award' | 'own' | 'median';

export interface AreaLegendEntry extends PlotLegendEntry {
  readonly id: AreaLegendId;
}

/**
 * 범례 줄이다. `marksCount`는 점을 껐어도 원래 내 점 수다 — 끈 계열 줄도 남아 다시 켤 수 있어야 하고, 줄 수가 같아야 그림 높이가 그대로다.
 * 첫 줄 표지는 보기 따라 막대·선이고 이름은 둘 다 `낙찰 값`이다.
 */
export function areaLegendEntries(
  view: DistributionView,
  mode: 'bars' | 'curve',
  marksCount: number
): readonly AreaLegendEntry[] {
  const rows: AreaLegendEntry[] = [
    {
      id: 'award',
      swatch: mode === 'bars' ? 'bar' : 'line',
      name: '낙찰 값',
      value: formatCount(view.total)
    }
  ];
  if (marksCount > 0)
    rows.push({ id: 'own', swatch: 'mine', name: '내 값', value: formatCount(marksCount) });
  if (view.medianPp !== null)
    rows.push({
      id: 'median',
      swatch: 'dash',
      name: '가운데',
      value: formatPercentPointDelta(view.medianPp)
    });
  return rows;
}

/** 짚은 막대의 값: 그 구간의 낙찰 공고 수와, 같은 구간에 넣은 내 값 수다. 점을 껐으면 내 값 줄은 기본 값을 둔다. */
export function binPicked(
  view: DistributionView,
  index: number
): Partial<Record<AreaLegendId, string>> {
  const bin = view.bins[index];
  if (bin === undefined) return {};
  const from = Number(bin.fromPp);
  const to = Number(bin.toPp);
  const mine = view.marks.filter((mark) => {
    const gap = Number(mark.gapPp);
    return gap >= from && gap < to;
  }).length;
  return {
    award: formatCount(bin.count),
    ...(view.marks.length === 0 ? {} : { own: formatCount(mine) })
  };
}

/** 짚은 누적 마디의 값: 그 자리 이상에서 낙찰된 공고의 몫이다. */
export function stepPicked(
  step: CumulativeStep,
  total: number
): Partial<Record<AreaLegendId, string>> {
  return { award: shareText(step.count, total) };
}

/** 짚은 내 점의 값: 하한선과의 차(그림 축과 같은 %p)다. */
export function markPicked(mark: DistributionMark): Partial<Record<AreaLegendId, string>> {
  return { own: formatPercentPointDelta(mark.gapPp) };
}

/** 범례 `내 값` 줄 켜고 끄기다. `count`는 끈 동안에도 원래 내 점 수다. */
export interface MarksToggle {
  readonly count: number;
  readonly pressed: boolean;
  readonly onPressedChange: (pressed: boolean) => void;
}

/** 범례 줄에 `내 값` 켜고 끄기를 잇는다. 켜고 끄는 계열이 하나뿐이라 범례 줄 자체가 단추다(§9.6). */
export function legendRowsOf(
  entries: readonly AreaLegendEntry[],
  marks: MarksToggle | null
): readonly PlotLegendRow[] {
  return entries.map((entry) =>
    entry.id === 'own' && marks !== null
      ? {
          ...entry,
          toggle: { pressed: marks.pressed, onPressedChange: marks.onPressedChange }
        }
      : entry
  );
}
