/**
 * @module 책임: 학교 지난 공고 그림의 그림 안 범례 글 — 보기(공고별 점·내 값과 낙찰 값)마다의 줄과 기본 값, 짚은 공고의 값 — 을 낸다.
 * 줄 이름은 계열 이름(`낙찰 값`·`내 값`)으로 짧게 두고 사업장 이름은 팁이 말한다(screen-system §9.6).
 */
import { formatCount, formatPercentPointDelta } from '@/shared/lib/number-format';
import type { PlotLegendEntry } from '@/shared/ui/plot/plot-legend-layout';

import {
  differenceOf,
  medianOf
} from '@/app/(workspace)/organizations/[organizationId]/_utils/decimal';
import type { PastRow } from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';

export type PastLegendId = 'award' | 'own' | 'diff' | 'median';

export interface PastLegendEntry extends PlotLegendEntry {
  readonly id: PastLegendId;
}

/** 고른 사업장이 넣은 낙찰 공고(내 값과 낙찰 값을 둘 다 아는 공고)다. 차이 보기에 서는 공고다. */
export function enteredRows(
  rows: readonly PastRow[],
  businessId: string | null
): readonly PastRow[] {
  if (businessId === null) return [];
  return rows.filter((row) => {
    const own = row.own[businessId]?.gapPp;
    return row.gapPp !== null && own !== null && own !== undefined;
  });
}

/**
 * 범례 줄이다. 공고별 점은 낙찰 값·내 값·가운데, 차이 보기는 낙찰 값·내 값·차이 가운데다 — 차이 보기는 낙찰 값 가운데 선을 그리지 않는다
 * (부품판 #998: 차이 보기의 답은 공고마다의 차이다).
 */
export function pastLegendEntries(input: {
  readonly view: 'dots' | 'gap';
  readonly awarded: readonly PastRow[];
  readonly businessId: string | null;
  readonly medianPp: string | null;
}): readonly PastLegendEntry[] {
  const entered = enteredRows(input.awarded, input.businessId);
  const gapView = input.view === 'gap';
  const rows: PastLegendEntry[] = [
    {
      id: 'award',
      swatch: 'dot',
      name: '낙찰 값',
      value: formatCount(gapView ? entered.length : input.awarded.length)
    }
  ];
  if (entered.length > 0)
    rows.push({ id: 'own', swatch: 'mine', name: '내 값', value: formatCount(entered.length) });
  if (gapView) {
    const businessId = input.businessId ?? '';
    const diff = medianOf(
      entered.map((row) => differenceOf(row.own[businessId]?.gapPp ?? '0', row.gapPp ?? '0'))
    );
    if (diff !== null)
      rows.push({
        id: 'diff',
        swatch: 'stem',
        name: '차이 가운데',
        value: formatPercentPointDelta(diff)
      });
  } else if (input.medianPp !== null) {
    rows.push({
      id: 'median',
      swatch: 'dash',
      name: '가운데',
      value: formatPercentPointDelta(input.medianPp)
    });
  }
  return rows;
}

/** 짚은 공고의 값: 그 공고의 낙찰 값과 고른 사업장의 내 값(하한선과의 차, 그림 세로축과 같은 %p)이다. 모르는 값은 기본 값을 둔다. */
export function pastPicked(
  row: PastRow,
  businessId: string | null
): Partial<Record<PastLegendId, string>> {
  const own = businessId === null ? null : (row.own[businessId]?.gapPp ?? null);
  return {
    ...(row.gapPp === null ? {} : { award: formatPercentPointDelta(row.gapPp) }),
    ...(own === null ? {} : { own: formatPercentPointDelta(own) })
  };
}
