/**
 * @module 책임: 오늘 시도별 새 공고 건수를 지도 칠 단계(건수 사분위)·범례·9×2 시도 목록(고름 상태)으로 옮긴다(web redesign 05 §5.5).
 *
 * 전국 탭은 서버가 사분위를 주지만 오늘 수집 응답은 건수만 싣는다. 하루 건수는 화면 칠 단계일 뿐 지표가 아니므로 web이 건수 있는
 * 시도들 사이 순위로 넷으로 나눈다 — 같은 건수는 같은 단계다.
 */
import type { IntakeTodaySido } from '@/api/intake';
import { formatCount } from '@/shared/lib/number-format';

import { legendOf, stepOf, type LegendStep, type MapStep } from '@/app/(workspace)/analysis/(tabs)/_utils/map-steps';

export interface TodaySidoItem {
  readonly id: string;
  readonly name: string;
  readonly count: number;
  readonly countText: string;
  readonly step: MapStep;
  readonly selected: boolean;
}

export interface TodaySidoShape {
  readonly id: string;
  readonly shapeKeys: readonly string[];
  readonly step: MapStep;
  readonly label: string;
}

export interface TodaySidosView {
  readonly items: readonly TodaySidoItem[];
  readonly shapes: readonly TodaySidoShape[];
  readonly legend: readonly LegendStep[];
  /** 공고지역을 시도로 옮기지 못한 줄 수다. 0이면 목록에 두지 않는다. */
  readonly unknownText: string | null;
  /** 고른 시도 이름. 칸 머리가 `경남만`으로 말한다. */
  readonly selectedName: string | null;
}

/** 건수 있는 시도들 사이 순위로 1~4를 매긴다. 같은 건수의 첫 순위를 그 건수 모두에 준다. 0건은 단계가 없다. */
export function quartilesOf(counts: readonly number[]): ReadonlyMap<number, number> {
  const positive = counts.filter((count) => count > 0).toSorted((a, b) => a - b);
  const result = new Map<number, number>();
  positive.forEach((count, index) => {
    if (!result.has(count))
      result.set(count, Math.min(4, Math.floor((index * 4) / positive.length) + 1));
  });
  return result;
}

const byCode = (a: IntakeTodaySido, b: IntakeTodaySido) =>
  a.sido.code.length - b.sido.code.length || a.sido.code.localeCompare(b.sido.code);

export function presentTodaySidos(
  bySido: { readonly sidos: readonly IntakeTodaySido[]; readonly unknownRegionCount: number },
  selected: string | null
): TodaySidosView {
  const quartiles = quartilesOf(bySido.sidos.map((sido) => sido.count));
  const rows = [...bySido.sidos].toSorted(byCode).map((sido) => {
    const quartile = quartiles.get(sido.count) ?? null;
    return {
      sido,
      quartile,
      item: {
        id: sido.sido.codeValueId,
        name: sido.sido.label ?? sido.sido.code,
        count: sido.count,
        countText: formatCount(sido.count),
        step: stepOf(quartile),
        selected: sido.sido.codeValueId === selected
      }
    };
  });
  return {
    items: rows.map((row) => row.item),
    shapes: rows.map((row) => ({
      id: row.item.id,
      shapeKeys: row.sido.shapeKeys,
      step: row.item.step,
      label: `${row.item.name}, 오늘 새 공고 ${row.item.countText}`
    })),
    legend: legendOf(rows.map((row) => ({ quartile: row.quartile, auctionCount: row.item.count }))),
    unknownText:
      bySido.unknownRegionCount > 0 ? `지역 모름 ${formatCount(bySido.unknownRegionCount)}` : null,
    selectedName: rows.find((row) => row.item.selected)?.item.name ?? null
  };
}
