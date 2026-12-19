/**
 * @module 책임: 칸 지도 응답과 내 지역(사업장이 넣는 참가제한지역)을 공고 지도 표시 모델 — 지도 탭(내 시도·전국 시도), 칸의 칠 단계·내 지역
 * 표시, 처음 고를 시도와 칸, 범례 — 로 옮긴다. 칸 배치는 응답이 소유하고 여기서 지역 목록을 선언하지 않는다(AGENTS 6).
 */
import type { AreaTile, AreaTileFigures, AreaTileMapV1Response } from '@/api/analysis';
import { splitAreaLabel } from '@/entities/area-figure/utils/area-figure';
import { formatCount } from '@/shared/lib/number-format';

/** 칠 단계다. `none`은 0건 회색, 나머지는 파랑 다섯 단계다(확정 시안 A의 범례). */
export type TileStep = 'none' | 'map-1' | 'map-2' | 'map-3' | 'map-4' | 'map-5';

/**
 * 단계 경계다(시안 A 범례 `0 · 1~9 · 10~49 · 50~99 · 100~299 · 300 이상`). 사분위가 아니라 고정 경계인 까닭: 시군구 칸은 시도마다 수가
 * 크게 달라(경기 시군구는 수천, 서울 구는 한 자리) 시도마다 사분위를 다시 자르면 같은 색이 시도마다 다른 수를 뜻한다. 50건 경계는 숫자를
 * 내는 표본 하한(ADR 0121 결정 2)과 같다.
 */
const STEP_BOUNDS: readonly { readonly min: number; readonly step: TileStep }[] = [
  { min: 300, step: 'map-5' },
  { min: 100, step: 'map-4' },
  { min: 50, step: 'map-3' },
  { min: 10, step: 'map-2' },
  { min: 1, step: 'map-1' }
];

export function tileStepOf(count: number): TileStep {
  return STEP_BOUNDS.find((bound) => count >= bound.min)?.step ?? 'none';
}

export const TILE_LEGEND: readonly { readonly step: TileStep; readonly label: string }[] = [
  { step: 'none', label: '0건' },
  { step: 'map-1', label: '1~9건' },
  { step: 'map-2', label: '10~49건' },
  { step: 'map-3', label: '50~99건' },
  { step: 'map-4', label: '100~299건' },
  { step: 'map-5', label: '300건 이상' }
];

export interface TileView {
  readonly areaId: string;
  /** 칸 안 이름(`김해시`, 전국 칸이면 `경남`)이다. */
  readonly name: string;
  /** 판 제목 이름(`경남 김해시`)이다. */
  readonly fullName: string;
  readonly row: number;
  readonly column: number;
  readonly count: number;
  readonly countText: string;
  readonly step: TileStep;
  /** 그 지역을 넣는 내 사업장 수다. 0이면 내 지역이 아니다. */
  readonly myBusinessCount: number;
  readonly figures: AreaTileFigures;
}

export interface TileGridView {
  /** 탭·주소 열쇠다. 시도면 그 시도 전체 코드 id, 전국이면 `all`. */
  readonly key: string;
  readonly tabLabel: string;
  /** 판 제목(`경남 시군구`·`전국 시도`)이다. */
  readonly title: string;
  readonly rows: number;
  readonly columns: number;
  readonly tiles: readonly TileView[];
  /** 시도 전체 코드(`경남 전체를 연 공고`)의 숫자다. 전국 탭은 없다. */
  readonly whole: { readonly areaId: string; readonly countText: string } | null;
}

export const NATIONAL_KEY = 'all';

export interface TileMapModel {
  readonly grids: ReadonlyMap<string, TileGridView>;
  /** 처음 보이는 탭 순서다 — 내 사업장이 많이 넣는 시도부터, 끝은 전국. */
  readonly tabs: readonly string[];
  readonly defaultGridKey: string;
  readonly period: string | null;
  readonly sampleCount: string;
}

function names(area: { readonly label: string | null; readonly code: string }) {
  const split = splitAreaLabel(area.label, area.code);
  const sido = split.sido?.trim() ?? null;
  const local = split.local?.trim() ?? null;
  return {
    sido,
    local,
    // 시도 전체 코드는 칸 안 이름이 시도다(`경남`).
    short: local ?? sido ?? `지역 ${area.code}`,
    full: [sido, local].filter((part) => part !== null).join(' ') || `지역 ${area.code}`
  };
}

function tileOf(tile: AreaTile, mine: ReadonlyMap<string, number>): TileView {
  const name = names(tile.area);
  return {
    areaId: tile.area.codeValueId,
    name: name.short,
    fullName: name.full,
    row: tile.row,
    column: tile.column,
    count: tile.figures.awardedCount,
    countText: formatCount(tile.figures.awardedCount),
    step: tileStepOf(tile.figures.awardedCount),
    myBusinessCount: mine.get(tile.area.codeValueId) ?? 0,
    figures: tile.figures
  };
}

/** 칸을 화면 배치 순서(행, 그다음 열)로 둔다. 응답 순서(코드 순)대로 그리면 키보드·낭독기 순서가 지도를 건너뛴다. */
function inReadingOrder(tiles: readonly TileView[]): readonly TileView[] {
  return tiles.toSorted((left, right) => left.row - right.row || left.column - right.column);
}

function boxOf(tiles: readonly TileView[]) {
  return {
    rows: Math.max(0, ...tiles.map((tile) => tile.row + 1)),
    columns: Math.max(0, ...tiles.map((tile) => tile.column + 1))
  };
}

/**
 * `mine`은 내 지역 id → 그 지역을 넣는 내 사업장 수다. 시도 칸은 그 시도 안 내 지역의 사업장 수를 더하지 않고 그 시도에 내 지역이 하나라도
 * 있으면 내 시도로 친다 — 한 사업장이 시도 안 여러 지역을 넣으면 더한 수가 사업장 수를 넘는다. 시도 칸의 수는 사업장 수가 아니라 표시 여부만 쓴다.
 */
export function presentTileMap(
  response: AreaTileMapV1Response,
  mine: ReadonlyMap<string, number>
): TileMapModel {
  const grids = new Map<string, TileGridView>();
  const weightBySido = new Map<string, number>();
  for (const grid of response.grids) {
    const tiles = inReadingOrder(grid.tiles.map((tile) => tileOf(tile, mine)));
    const sidoName = names(grid.sido).sido ?? names(grid.sido).short;
    const weight =
      tiles.reduce((sum, tile) => sum + tile.myBusinessCount, 0) +
      (mine.get(grid.sido.codeValueId) ?? 0);
    weightBySido.set(grid.sido.codeValueId, weight);
    grids.set(grid.sido.codeValueId, {
      key: grid.sido.codeValueId,
      tabLabel: sidoName,
      title: `${sidoName} 시군구`,
      ...boxOf(tiles),
      tiles,
      whole: {
        areaId: grid.sido.codeValueId,
        countText: formatCount(grid.whole.awardedCount)
      }
    });
  }
  const sidoTiles = inReadingOrder(
    response.sidos.map((tile) => {
      const view = tileOf(tile, mine);
      return { ...view, myBusinessCount: (weightBySido.get(view.areaId) ?? 0) > 0 ? 1 : 0 };
    })
  );
  grids.set(NATIONAL_KEY, {
    key: NATIONAL_KEY,
    tabLabel: '전국 시도',
    title: '전국 시도',
    ...boxOf(sidoTiles),
    tiles: sidoTiles,
    whole: null
  });
  const mySidos = [...weightBySido]
    .filter(([, weight]) => weight > 0)
    .toSorted((left, right) => right[1] - left[1])
    .map(([key]) => key);
  return {
    grids,
    tabs: [...mySidos, NATIONAL_KEY],
    defaultGridKey: mySidos[0] ?? NATIONAL_KEY,
    period:
      response.period === null
        ? null
        : `개찰일 기준 ${monthDay(response.period.fromKst)}~${monthDay(response.period.throughKst)}`,
    sampleCount: formatCount(response.meta.sampleCount)
  };
}

/** `2026-11-20` → `11월 20일`. */
function monthDay(date: string): string {
  const [, month = '', day = ''] = date.split('-');
  return `${Number(month)}월 ${Number(day)}일`;
}

/**
 * 탭 순서다. 주소로 연 시도가 내 시도가 아니면(전국 칸을 눌러 들어감) 전국 앞에 끼운다 — 탭 줄에 없는 시도를 보고 있으면 어디인지 잃는다.
 */
export function tabsWith(model: TileMapModel, current: string): readonly string[] {
  if (model.tabs.includes(current) || !model.grids.has(current)) return model.tabs;
  return [...model.tabs.slice(0, -1), current, NATIONAL_KEY];
}

/**
 * 처음 고를 칸이다. 내 사업장이 가장 많이 넣는 칸, 없으면 낙찰이 가장 많은 칸이다. 주소로 받은 칸이 그 판에 있으면 그것을 쓴다.
 */
export function selectedTileOf(grid: TileGridView, requested: string | null): TileView | null {
  const found = grid.tiles.find((tile) => tile.areaId === requested);
  if (found !== undefined) return found;
  const byMine = grid.tiles.toSorted(
    (left, right) => right.myBusinessCount - left.myBusinessCount || right.count - left.count
  );
  return byMine[0] ?? null;
}
