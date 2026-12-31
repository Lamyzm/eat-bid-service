/**
 * @module 책임: 학교 지난 공고 그림의 그림 위 범례 글 — 보기(공고별 점·내 값과 낙찰 값)마다의 줄과 기본 값, 짚은 공고의 값, 줄 수의
 * 끝 — 을 낸다.
 * 줄 이름은 계열 이름(`낙찰 값`·`내 값`)으로 짧게 두고 사업장 이름은 팁이 말한다(screen-system §9.6).
 */
import { formatCount, formatPercentPointDelta } from '@/shared/lib/number-format';
import type { PlotLegendEntry } from '@/shared/ui/plot/plot-legend-layout';

import { differenceOf } from '@/app/(workspace)/organizations/[organizationId]/_utils/decimal';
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
 * 지난 공고 범례 칸 높이다(폭 질의). 글이 가장 긴 범례(공고별 점의 낙찰 값·내 값·낙찰 값 가운데와 전국 낙찰 켜고 끄기, 짚은 값과 전국 낙찰
 * 만 단위 건수)가 375(칸 약 330)에서는 세 줄, @md(448)부터 두 줄, @3xl(768)부터 한 줄에 든다 — 보기·사업장·짚기·건수로 글이 바뀌어도 칸
 * 높이는 칸 폭만 따른다(§9.6). 두 단계(`xl` 한 줄)로는 전국 낙찰 줄(#1044)이 더해진 짚은 범례가 375·631에서 넘쳤다(layout-grammar).
 */
export const PAST_LEGEND_HEIGHT = 'h-20 @md/plot-legend:h-13 @3xl/plot-legend:h-6';

/** 짚지 않았을 때의 `차이` 줄 값이다. UI가 차이의 가운데를 새로 지어 내지 않는다(§9.5) — 짚은 공고 하나의 차이만 보인다. */
const NO_PICK = '–';

/**
 * 범례 줄이다. 공고별 점은 낙찰 값·내 값·낙찰 값 가운데, 차이 보기는 넣은 공고의 낙찰 값·내 값·차이다. 차이 보기의 첫 줄 이름은 분모가
 * 넣은 공고임을 드러낸다. `차이`는 짚은 공고의 값만 보이고 짚지 않았으면 `–`다.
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
      name: gapView ? '넣은 공고의 낙찰 값' : '낙찰 값',
      value: formatCount(gapView ? entered.length : input.awarded.length)
    }
  ];
  if (entered.length > 0)
    rows.push({ id: 'own', swatch: 'mine', name: '내 값', value: formatCount(entered.length) });
  if (gapView) rows.push({ id: 'diff', swatch: 'stem', name: '차이', value: NO_PICK });
  else if (input.medianPp !== null)
    rows.push({
      id: 'median',
      swatch: 'dash',
      name: '낙찰 값 가운데',
      value: formatPercentPointDelta(input.medianPp)
    });
  return rows;
}

/**
 * 짚은 공고의 값: 그 공고의 낙찰 값, 고른 사업장의 내 값(둘 다 하한선과의 차, 그림 세로축과 같은 %p)과 둘의 차이(내 값 − 낙찰 값)다.
 * 모르는 값은 기본 값을 둔다.
 */
export function pastPicked(
  row: PastRow,
  businessId: string | null
): Partial<Record<PastLegendId, string>> {
  const award = row.shownGapPp;
  const own = businessId === null ? null : (row.own[businessId]?.shownGapPp ?? null);
  return {
    ...(award === null ? {} : { award: formatPercentPointDelta(award) }),
    ...(own === null ? {} : { own: formatPercentPointDelta(own) }),
    ...(own === null || award === null
      ? {}
      : { diff: formatPercentPointDelta(differenceOf(own, award)) })
  };
}
