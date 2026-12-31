/** @module 책임: 건수가 많을수록 짙어지는 정도를 정한다. 지도는 네 단계로, 숫자가 위에 서는 타일은 글자가 읽히는 두 바탕으로 칠한다. */

/** 지도의 색 단계다. 0건은 0이고 많을수록 짙다. 색은 `fill-map-1`부터 `fill-map-4`다. */
export type MapStep = 0 | 1 | 2 | 3 | 4;

/** 가장 많은 시도의 몇 배부터 다음 단계인가다. 짙은 단계부터다. 접힌 지도는 건수를 적지 않으므로 많은 곳과 적은 곳이 색만으로 갈려야 한다. */
const STEP_FROM = [
  [0.7, 4],
  [0.45, 3],
  [0.25, 2]
] as const;

export function mapStepOf(count: number, most: number): MapStep {
  if (count === 0 || most === 0) return 0;
  return STEP_FROM.find(([from]) => count / most >= from)?.[1] ?? 1;
}

/** 가장 옅은 칠이다. 1건인 곳도 0건인 곳과 달라 보인다. */
const FAINTEST = 0.16;

/** 가장 많은 곳을 1로 본 짙기다. 0건은 0이다. 제곱근을 써서 한두 곳에 몰린 날에도 나머지가 한 색이 되지 않는다. */
function heatOf(count: number, most: number): number {
  return count === 0 || most === 0 ? 0 : FAINTEST + (1 - FAINTEST) * Math.sqrt(count / most);
}

/** 이보다 짙은 타일은 온전한 칸 그림색에 흰 글자로 선다. */
const FULL_FROM = 0.78;

/**
 * 타일의 바탕이다. 중간 짙기에서는 짙은 글자도 흰 글자도 대비가 4.5에 못 미쳐(가장 나쁜 곳 3.6) 그 구간을 쓰지 않는다. `full`은 온전한 색에 흰 글자, 나머지는
 * 옅은 색에 짙은 글자이고 `strength`(0~1)를 옅은 쪽의 한도에 곱한다(`national.css`의 `--tile-soft`).
 */
export interface TileHeat {
  readonly full: boolean;
  readonly strength: number;
}

export function tileHeatOf(count: number, most: number): TileHeat {
  const heat = heatOf(count, most);
  return heat >= FULL_FROM
    ? { full: true, strength: 1 }
    : { full: false, strength: heat / FULL_FROM };
}
