/**
 * @module 책임: 0.1%p 간격으로 온 분포를 이웃 둘씩 합쳐 0.2%p 막대로 세우고, 이 공고의 낙찰값이 든 막대를 찾는다. 축은 하한율에서 정해 같은 하한율의 공고끼리 같은
 * 자리가 같은 값이다.
 */
import type { AnalysisDistributionV1Response } from '@/api/analysis';

const BAR = 0.2;

export interface MarketBar {
  readonly from: number;
  readonly count: number;
}

export interface MarketShape {
  /** 낙찰 건수다. */
  readonly total: number;
  /** 가운데 값(기초금액 대비 %)이다. */
  readonly median: string | null;
  readonly barsOf: (from: number, length: number) => readonly MarketBar[];
}

/** 십진 글을 0.1%p 자리의 정수로 센다. 소수끼리 더한 끝수가 막대를 옮기지 않는다. */
function tenths(value: number): number {
  return Math.round(value * 10);
}

export function presentMarket(response: AnalysisDistributionV1Response): MarketShape {
  const counts = new Map(
    response.bins.map((bin) => [tenths(Number(bin.from.value)), bin.comparisonCount])
  );
  return {
    total: response.meta.comparisonTotal,
    median: response.comparisonSummary?.median?.value ?? null,
    barsOf: (from, length) =>
      Array.from({ length }, (_, index) => {
        const at = tenths(from) + index * 2;
        return { from: at / 10, count: (counts.get(at) ?? 0) + (counts.get(at + 1) ?? 0) };
      })
  };
}

/** 값이 든 막대의 차례다. 어느 막대에도 없으면 -1이다. */
export function barAt(bars: readonly MarketBar[], value: number | null): number {
  return value === null
    ? -1
    : bars.findIndex(({ from }) => value >= from - 1e-9 && value < from + BAR - 1e-9);
}
