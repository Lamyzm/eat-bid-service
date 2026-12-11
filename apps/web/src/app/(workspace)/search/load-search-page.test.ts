import { describe, expect, test } from 'bun:test';
import type { SearchDirectoryV1Response } from '@eatbid/contracts/api/v1/directory';

import type { SearchDirectoryRead } from '@/api/directory/server';

import { loadSearchPage } from './load-search-page';

const area = {
  codeValueId: '15653',
  code: '15653',
  scheme: 'eat:eligibility-area',
  label: '경남/김해시'
};

function response(kind: SearchDirectoryV1Response['query']['kind']): SearchDirectoryV1Response {
  return {
    query: { q: '김해', kind },
    asOf: '2026-12-11T03:00:00Z',
    organizations:
      kind === null || kind === 'organization'
        ? {
            totalCount: 60,
            rows: [
              { organizationId: '41', label: '김해초등학교', openAuctionCount: 2, openAuctions: [] }
            ]
          }
        : null,
    areas:
      kind === null || kind === 'area'
        ? {
            totalCount: 1,
            window: { fromMonth: '2025-12', throughMonth: '2026-11' },
            floorRate: { value: '90.000', unit: 'percentage-points' },
            roundSummaryBuildId: '4961',
            rows: [{ area, auctionCount: 1392 }]
          }
        : null,
    auctions: null
  };
}

function reader(asked: unknown[]) {
  return async (input: {
    readonly q: string;
    readonly kind?: 'organization' | 'area' | 'auction';
  }): Promise<SearchDirectoryRead> => {
    asked.push(input);
    return { kind: 'found', response: response(input.kind ?? null) };
  };
}

describe('검색 화면 조립', () => {
  test('두 글자가 안 되는 검색어는 묻지 않는다', async () => {
    const asked: unknown[] = [];
    expect(await loadSearchPage({ search: { q: '김', kind: null }, read: reader(asked) })).toEqual({
      kind: 'blank'
    });
    expect(asked).toEqual([]);
  });

  test('탭의 수는 가벼운 검색에서, 표는 고른 종류의 검색에서 온다', async () => {
    const asked: unknown[] = [];
    const view = await loadSearchPage({
      search: { q: ' 김해 ', kind: 'area' },
      read: reader(asked)
    });
    expect(asked).toEqual([{ q: '김해' }, { q: '김해', kind: 'area' }]);
    expect(view).toMatchObject({
      kind: 'found',
      tabs: [
        { kind: 'organization', label: '학교', count: '60곳', current: false },
        {
          kind: 'area',
          label: '지역',
          count: '1곳',
          current: true,
          href: '/search?q=%EA%B9%80%ED%95%B4&kind=area'
        }
      ],
      table: {
        kind: 'area',
        rows: [{ name: '경남 김해시', count: '1,392건', href: '/floor?area=15653' }]
      },
      note: '2025년 12월~2026년 11월, 낙찰하한율 90% 공고 기준이에요',
      hidden: null
    });
  });

  test('학교 탭이 기본이고 다 담지 못한 줄 수를 알린다', async () => {
    const view = await loadSearchPage({ search: { q: '김해', kind: null }, read: reader([]) });
    expect(view).toMatchObject({ table: { kind: 'organization' }, hidden: 59, note: null });
  });

  test('읽지 못하면 실패를 값으로 돌려준다', async () => {
    const view = await loadSearchPage({
      search: { q: '김해', kind: null },
      read: async () => ({ kind: 'read-failed' })
    });
    expect(view).toEqual({ kind: 'read-failed', q: '김해' });
  });
});
