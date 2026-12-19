import { describe, expect, test } from 'bun:test';

import {
  myAreaBusinessCounts,
  tileMapResponse
} from '@/app/(workspace)/map/__fixtures__/notice-map';
import {
  NATIONAL_KEY,
  presentTileMap,
  selectedTileOf,
  tabsWith,
  tileStepOf
} from './present-tile-map';

describe('공고 지도 칸 지도 표시 모델', () => {
  test('칠 단계는 시안 범례 경계를 따른다', () => {
    expect([0, 1, 9, 10, 49, 50, 99, 100, 299, 300].map(tileStepOf)).toEqual([
      'none',
      'map-1',
      'map-1',
      'map-2',
      'map-2',
      'map-3',
      'map-3',
      'map-4',
      'map-4',
      'map-5'
    ]);
  });

  test('내 사업장이 많이 넣는 시도부터 탭을 놓고 끝은 전국이다', () => {
    const model = presentTileMap(tileMapResponse, myAreaBusinessCounts);
    expect(model.tabs).toEqual(['4900', '1800', NATIONAL_KEY]);
    expect(model.defaultGridKey).toBe('4900');
    expect(model.grids.get('4900')?.tabLabel).toBe('경남');
  });

  test('시군구 칸은 짧은 이름과 내 사업장 수를 싣고 판 크기를 배치에서 센다', () => {
    const grid = presentTileMap(tileMapResponse, myAreaBusinessCounts).grids.get('4900');
    const gimhae = grid?.tiles.find((tile) => tile.areaId === '4901');
    expect(gimhae).toMatchObject({ name: '김해시', fullName: '경남 김해시', myBusinessCount: 5 });
    expect(gimhae?.countText).toBe('204건');
    expect(grid).toMatchObject({ rows: 4, columns: 6 });
    expect(grid?.whole?.countText).toBe('176건');
  });

  test('전국 시도 칸은 내 지역이 든 시도만 내 시도로 표시한다', () => {
    const grid = presentTileMap(tileMapResponse, myAreaBusinessCounts).grids.get(NATIONAL_KEY);
    const mineNames = grid?.tiles
      .filter((tile) => tile.myBusinessCount > 0)
      .map((tile) => tile.name);
    expect(mineNames).toEqual(['경남', '전남광주']);
  });

  test('처음 고르는 칸은 내 사업장이 가장 많은 칸이고 주소의 칸이 있으면 그것이다', () => {
    const grid = presentTileMap(tileMapResponse, myAreaBusinessCounts).grids.get('4900');
    if (grid === undefined) throw new Error('경남 판이 없다');
    expect(selectedTileOf(grid, null)?.areaId).toBe('4901');
    expect(selectedTileOf(grid, '4904')?.areaId).toBe('4904');
    expect(selectedTileOf(grid, '없는칸')?.areaId).toBe('4901');
  });

  test('내 지역이 없으면 전국 탭 하나로 시작하고 기간 글을 만든다', () => {
    const model = presentTileMap(tileMapResponse, new Map());
    expect(model.tabs).toEqual([NATIONAL_KEY]);
    expect(model.period).toBe('개찰일 기준 11월 20일~12월 19일');
  });

  test('주소로 연 시도가 내 시도가 아니면 전국 앞에 끼운다', () => {
    const model = presentTileMap(tileMapResponse, new Map([['4901', 1]]));
    expect(tabsWith(model, '1800')).toEqual(['4900', '1800', NATIONAL_KEY]);
    expect(tabsWith(model, '4900')).toEqual(['4900', NATIONAL_KEY]);
  });

  test('칸은 화면 배치 순서(행, 열)로 놓여 키보드 순서가 지도를 따라간다', () => {
    const grid = presentTileMap(tileMapResponse, myAreaBusinessCounts).grids.get('4900');
    const order = grid?.tiles.map((tile) => [tile.row, tile.column]) ?? [];
    const sorted = order.toSorted((left, right) => left[0]! - right[0]! || left[1]! - right[1]!);
    expect(order).toEqual(sorted);
    expect(grid?.tiles[0]?.name).toBe('거창군');
  });
});
