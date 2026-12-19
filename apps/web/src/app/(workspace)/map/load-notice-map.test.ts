import { describe, expect, test } from 'bun:test';

import { areaAwardsResponse, tileMapResponse } from './__fixtures__/notice-map';
import { loadNoticeMap } from './load-notice-map';

const overview = {
  kind: 'overview',
  response: {
    businesses: [],
    areas: [
      {
        reference: {
          area: {
            codeValueId: '4901',
            code: '15653',
            scheme: 'eat:eligibility-area',
            label: '경남/김해시'
          },
          sido: null,
          wholeSido: false
        },
        auctionCount: 10,
        aboveFloorPp: { kind: 'too-few', count: 10 },
        openCount: 0,
        businessIds: ['1', '4', '5']
      }
    ],
    meta: {
      lineage: {
        buildId: null,
        sourceReleaseId: null,
        calcVersion: null,
        computedAt: null,
        coverage: null,
        regionScheme: null
      },
      period: null,
      calculationVersion: 'area-market-1'
    }
  }
} as const;

describe('공고 지도 첫 읽기', () => {
  test('셋을 읽어 내 지역 사업장 수를 지역 id로 묶는다', async () => {
    const view = await loadNoticeMap({
      readTileMap: async () => tileMapResponse,
      readMyAreas: async () => overview as never,
      readAwards: async () => ({ kind: 'awards', response: areaAwardsResponse })
    });
    expect(view.kind).toBe('ready');
    if (view.kind === 'ready') expect(view.mine).toEqual({ '4901': 3 });
  });

  test('내 지역을 못 읽어도 지도와 소식 줄은 그린다', async () => {
    const view = await loadNoticeMap({
      readTileMap: async () => tileMapResponse,
      readMyAreas: async () => {
        throw new Error('끊김');
      },
      readAwards: async () => ({ kind: 'awards', response: areaAwardsResponse })
    });
    expect(view.kind === 'ready' && Object.keys(view.mine)).toEqual([]);
  });

  test('이용권이 없으면 권한 없음, 사업장이 없으면 사업장 없음이다', async () => {
    const base = {
      readTileMap: async () => tileMapResponse,
      readMyAreas: async () => overview as never
    };
    expect(
      await loadNoticeMap({ ...base, readAwards: async () => ({ kind: 'forbidden' }) })
    ).toEqual({
      kind: 'forbidden'
    });
    const empty = { ...areaAwardsResponse, businesses: [] };
    expect(
      await loadNoticeMap({
        ...base,
        readAwards: async () => ({ kind: 'awards', response: empty })
      })
    ).toEqual({ kind: 'no-business' });
  });

  test('칸 지도를 못 읽으면 실패다', async () => {
    const view = await loadNoticeMap({
      readTileMap: async () => {
        throw new Error('503');
      },
      readMyAreas: async () => overview as never,
      readAwards: async () => ({ kind: 'awards', response: areaAwardsResponse })
    });
    expect(view).toEqual({ kind: 'failed' });
  });
});
