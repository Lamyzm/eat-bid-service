/**
 * @module 책임: 현황판에서 고른 지역을 든다 — 시도는 하나, 그 안의 시군구는 여러 곳 — 고 누를 때마다 다음 고름을 정한다. 시군구 타일에 보이는 시도(`look`)와
 * 고른 지역은 다르다. 전국을 고른 채로도 타일에는 한 시도가 서 있다.
 */
export interface RegionPick {
  /** 시군구 타일에 보이는 시도의 id다. */
  readonly look: string;
  /** 고른 지역이다. `nation`이면 타일의 시도는 보이기만 하고 고르지 않았다. */
  readonly scope: 'nation' | 'sido';
  /** 고른 시군구의 id다. 누른 차례이고, 비면 시도 전체다. */
  readonly sigungus: readonly string[];
}

export function openingPick(look: string): RegionPick {
  return { look, scope: 'nation', sigungus: [] };
}

/** 전국으로 돌아간다. 보던 시도의 타일은 그대로 둔다. */
export function pickNation({ look }: RegionPick): RegionPick {
  return openingPick(look);
}

/** 시도를 고르면 타일도 그 시도로 바뀌고 시군구는 비운다. */
export function pickSido(sido: string): RegionPick {
  return { look: sido, scope: 'sido', sigungus: [] };
}

/** 타일에서 켜 둔 시군구로 바꾼다. 모두 끄면 그 시도 전체다. */
export function pickSigungus({ look }: RegionPick, sigungus: readonly string[]): RegionPick {
  return { look, scope: 'sido', sigungus };
}

/** 목록에 거는 지역이다. 시군구는 차례를 맞춘다 — 누른 차례가 달라도 같은 목록이다. */
export interface RegionFilter {
  readonly sido: string | null;
  readonly sigungus: readonly string[];
}

export function filterOf({ look, scope, sigungus }: RegionPick): RegionFilter {
  return scope === 'nation'
    ? { sido: null, sigungus: [] }
    : { sido: look, sigungus: sigungus.toSorted() };
}
