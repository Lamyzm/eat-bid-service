/**
 * @module 책임: 지역 낙찰 값 분포 막대의 그림 위 범례 글 — 줄(낙찰 값·내 값·낙찰 값 가운데)의 기본 값과, 짚은 막대·내 점의
 * 값 — 을 표시 모델에서 낸다(screen-system §9.6).
 */
import { formatCount, formatPercentPointDelta } from '@/shared/lib/number-format';
import type { PlotLegendEntry, PlotLegendRow } from '@/shared/ui/plot/plot-legend-layout';

import { stackMarks } from './distribution-option';
import type { DistributionMark, DistributionView } from './distribution-view';

export type AreaLegendId = 'award' | 'own' | 'median';

export interface AreaLegendEntry extends PlotLegendEntry {
  readonly id: AreaLegendId;
}

/** 범례 칸이 한 줄 높이가 되는 칸 폭 단계다(§9.6). */
export const AREA_LEGEND_ONE_LINE_FROM = '2xl';

/**
 * 범례 줄이다. `marksCount`는 점을 껐어도 원래 내 점 수다 — 끈 계열 줄도 남아 다시 켤 수 있어야 하고, 줄 수가 같아야 그림 높이가 그대로다.
 */
export function areaLegendEntries(
  view: DistributionView,
  marksCount: number
): readonly AreaLegendEntry[] {
  const rows: AreaLegendEntry[] = [
    {
      id: 'award',
      swatch: 'bar',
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
      name: '낙찰 값 가운데',
      value: formatPercentPointDelta(view.medianPp)
    });
  return rows;
}

/**
 * 짚은 막대의 값: 그 구간의 낙찰 공고 수와, 그 구간 아래 점 칸에 놓인 내 값 수다. 내 점은 그림이 `stackMarks`로 구간에 놓으므로(범위 밖
 * 값은 끝 구간으로 당겨진다) 같은 놓임으로 세야 범례 숫자가 그림의 점 수와 맞는다. 점을 껐으면 내 값 줄은 기본 값을 둔다.
 */
export function binPicked(
  view: DistributionView,
  index: number
): Partial<Record<AreaLegendId, string>> {
  const bin = view.bins[index];
  if (bin === undefined) return {};
  const from = Number(bin.fromPp);
  const to = Number(bin.toPp);
  const mine = stackMarks(view).filter((mark) => mark.x >= from && mark.x < to).length;
  return {
    award: formatCount(bin.count),
    ...(view.marks.length === 0 ? {} : { own: formatCount(mine) })
  };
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
