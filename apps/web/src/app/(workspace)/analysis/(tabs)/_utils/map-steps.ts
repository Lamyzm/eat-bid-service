/**
 * @module 책임: 시도 공고 수 사분위(서버가 정함)를 지도 칠 단계와 범례 값 범위로 옮긴다. 전국·오늘 수집 지도가 같은 단계를 쓴다.
 */
import { formatCount } from '@/shared/lib/number-format';

/**
 * 칠 단계다. 0건·표본 없음은 눌림 회색이고, 사분위 넷은 파랑 다섯 단계 중 위 넷이다 — 가장 옅은 `map-1`은 회색 바탕과 대비가 낮아
 * 공고가 있는 시도와 없는 시도가 구별되지 않는다(core9 결정 11 지도 단계).
 */
export type MapStep = 'none' | 'map-2' | 'map-3' | 'map-4' | 'map-5';

export function stepOf(quartile: number | null): MapStep {
  switch (quartile) {
    case 1:
      return 'map-2';
    case 2:
      return 'map-3';
    case 3:
      return 'map-4';
    case 4:
      return 'map-5';
    default:
      return 'none';
  }
}

export interface LegendStep {
  readonly step: MapStep;
  /** `1~1,931건`처럼 그 단계 시도들의 공고 수 범위다. */
  readonly label: string;
}

/** 범례다. 단계마다 실제로 그 단계에 든 시도들의 최소~최대 공고 수를 적는다 — 경계를 지어내지 않는다. 비는 단계는 뺀다. */
export function legendOf(
  sidos: readonly { readonly quartile: number | null; readonly auctionCount: number }[]
): readonly LegendStep[] {
  const steps: LegendStep[] = [{ step: 'none', label: '0건' }];
  for (const quartile of [1, 2, 3, 4]) {
    const counts = sidos
      .filter((sido) => sido.quartile === quartile)
      .map((sido) => sido.auctionCount);
    if (counts.length === 0) continue;
    const low = Math.min(...counts);
    const high = Math.max(...counts);
    steps.push({
      step: stepOf(quartile),
      label:
        low === high
          ? formatCount(low)
          : `${formatCount(low).replace('건', '')}~${formatCount(high)}`
    });
  }
  return steps;
}
