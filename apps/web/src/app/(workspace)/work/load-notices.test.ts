import { describe, expect, test } from 'bun:test';
import type { NoticeListInput } from '@/api/auctions';

import { AREAS, CATALOG, TODAY } from './__fixtures__/notices';
import { loadNotices, type NoticesDependencies } from './load-notices';
import { NO_CONDITIONS } from '@/entities/open-notice/utils/notice-search';

const forbidden = async () => ({ kind: 'forbidden' }) as never;
const fail = async () => Promise.reject(new Error('끊김'));

function dependencies(over: Partial<NoticesDependencies> = {}) {
  const asked: NoticeListInput[] = [];
  const all: NoticesDependencies = {
    businessIds: [],
    search: NO_CONDITIONS,
    today: TODAY,
    readSession: async () =>
      ({
        kind: 'session',
        response: { state: 'active', principalId: 'p', workspace: { workspaceId: 'w' } }
      }) as never,
    readBusinesses: async () => ({ kind: 'businesses', response: { businesses: [] } }) as never,
    readHistory: async () =>
      ({
        kind: 'history',
        response: {
          total: {
            areas: [{ area: AREAS.gimhae, count: 3 }],
            items: [{ item: '육류', count: 3 }]
          }
        }
      }) as never,
    readMarks: async () => ({}) as never,
    readSummary: async () => CATALOG,
    readList: async (input) => {
      asked.push(input);
      return { auctions: [] } as never;
    },
    ...over
  };
  return { all, asked };
}

describe('넣을 공고 첫 읽기(load-notices)', () => {
  test('최근 넣은 지역과 그 시도 전체, 최근 넣은 품목으로 목록을 묻는다', async () => {
    const { all, asked } = dependencies();
    const load = await loadNotices(all);
    expect(load.kind).toBe('ready');
    expect(asked).toEqual([
      {
        eligibilityArea: ['100', '101'],
        eligibilityUnknown: 'exclude',
        items: ['육류'],
        itemUnknown: 'include'
      }
    ]);
  });

  test('최근 넣은 지역을 못 읽으면 전국 목록으로 메우지 않고 목록을 비워 둔다', async () => {
    const { all, asked } = dependencies({ readHistory: fail });
    expect(await loadNotices(all)).toMatchObject({
      kind: 'ready',
      reads: { history: null, list: null, summary: null }
    });
    expect(asked).toEqual([]);
  });

  test('고른 지역의 이름을 모르면 어긋난 조건으로 읽지 않고 목록과 건수를 비워 둔다', async () => {
    const { all, asked } = dependencies({ search: { ...NO_CONDITIONS, area: ['999'] } });
    expect(await loadNotices(all)).toMatchObject({
      kind: 'ready',
      reads: { catalog: { data: CATALOG }, list: null, summary: null }
    });
    expect(asked).toEqual([]);
  });

  test('목록만 실패해도 건수는 넘긴다', async () => {
    const load = await loadNotices(dependencies({ readList: fail }).all);
    expect(load).toMatchObject({
      kind: 'ready',
      reads: { list: { data: null }, summary: { data: CATALOG } }
    });
  });

  test('남의 사업장이면 권한 없음이다', async () => {
    expect(await loadNotices(dependencies({ readHistory: forbidden }).all)).toEqual({
      kind: 'forbidden'
    });
  });

  test('누구의 화면인지 모르면 조회 실패다', async () => {
    expect(await loadNotices(dependencies({ readSession: fail }).all)).toEqual({ kind: 'failed' });
  });
});
