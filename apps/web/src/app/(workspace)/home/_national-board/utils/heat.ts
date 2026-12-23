/** @module 책임: 건수가 많을수록 짙어지는 정도를 정한다. 지도는 이어지는 짙기로, 숫자가 위에 서는 타일은 글자가 읽히는 두 바탕으로 칠한다. */

/** 가장 옅은 칠이다. 1건인 곳도 0건인 곳과 달라 보인다. */
const FAINTEST = 0.16;

/** 가장 많은 곳을 1로 본 짙기다. 0건은 0이다. 제곱근을 써서 한두 곳에 몰린 날에도 나머지가 한 색이 되지 않는다. */
export function heatOf(count: number, most: number): number {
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
