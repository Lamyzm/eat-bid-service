/** @module 책임: 건수가 많을수록 짙어지는 정도를 정한다. 지도는 이어지는 짙기로, 숫자가 위에 서는 타일은 글자가 읽히는 두 바탕으로 칠한다. */

/** 1건인 시군구 타일의 짙기다. 0건인 곳과 달라 보인다. */
const FAINTEST_TILE = 0.16;

/** 1건인 시도의 짙기다. 지도의 바탕도 하늘색이라 타일보다 짙어야 땅으로 보인다. */
const FAINTEST_SIDO = 0.34;

/** 가장 많은 곳을 1로 본 짙기다. 0건은 0이다. 제곱근을 써서 한두 곳에 몰린 날에도 나머지가 한 색이 되지 않는다. */
function heatOf(count: number, most: number, faintest: number): number {
  return count === 0 || most === 0 ? 0 : faintest + (1 - faintest) * Math.sqrt(count / most);
}

/** 지도에서 시도 도형을 칠하는 짙기다(0~1). */
export function sidoHeatOf(count: number, most: number): number {
  return heatOf(count, most, FAINTEST_SIDO);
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
  const heat = heatOf(count, most, FAINTEST_TILE);
  return heat >= FULL_FROM
    ? { full: true, strength: 1 }
    : { full: false, strength: heat / FULL_FROM };
}
