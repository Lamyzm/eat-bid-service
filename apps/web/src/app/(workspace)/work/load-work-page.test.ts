import { describe, expect, test } from 'bun:test';

import type { MyBusinessesRead } from '@/api/account/server';

import { WORK_BUSINESSES, WORK_FACETS, workBoardResponse } from './__fixtures__/work-board';
import { loadWorkPage, type WorkPageDependencies } from './load-work-page';

const none = { businessIds: [], eligibilityAreaIds: [], items: [] };
const listed = {
  kind: 'businesses',
  response: { businesses: WORK_BUSINESSES }
} as MyBusinessesRead;

function dependencies(overrides: Partial<WorkPageDependencies> = {}): WorkPageDependencies {
  return {
    firm: null,
    conditions: none,
    readBoard: async () => ({ kind: 'board', response: workBoardResponse() }),
    readFacets: async () => ({ kind: 'facets', response: WORK_FACETS }),
    readBusinesses: async () => listed,
    readBrowse: async () => {
      throw new Error('둘러보기를 읽으면 안 된다');
    },
    ...overrides
  };
}

describe('넣을 공고 첫 읽기(load-work-page)', () => {
  test('목록·건수·사업장을 함께 싣고 지역 모르는 사업장 이름을 따로 낸다', async () => {
    const view = await loadWorkPage(dependencies());
    if (view.kind !== 'ready') throw new Error('목록이어야 한다');
    expect(view.reads.facets).toBe(WORK_FACETS);
    expect(view.checkingSome).toEqual(
      WORK_BUSINESSES.slice(8).map((business) => business.supplierLabel ?? '')
    );
  });

  test('건수를 못 읽어도 목록은 그린다', async () => {
    const view = await loadWorkPage(
      dependencies({ readFacets: async () => Promise.reject(new Error('끊김')) })
    );
    expect(view).toMatchObject({ kind: 'ready', reads: { facets: null } });
  });

  test('목록 권한이 없으면 권한 없음이다', async () => {
    const view = await loadWorkPage(
      dependencies({ readBoard: async () => ({ kind: 'forbidden' }) })
    );
    expect(view.kind).toBe('forbidden');
  });

  test('목록 읽기가 실패하면 조회 실패다', async () => {
    const view = await loadWorkPage(
      dependencies({ readBoard: async () => Promise.reject(new Error('끊김')) })
    );
    expect(view.kind).toBe('failed');
  });

  test('등록 사업장이 없으면 사업장 없음이다', async () => {
    const view = await loadWorkPage(
      dependencies({
        readBusinesses: async () =>
          ({ kind: 'businesses', response: { businesses: [] } }) as MyBusinessesRead
      })
    );
    expect(view.kind).toBe('no-business');
  });

  test('모든 사업장의 지역을 모르면 빈 목록이 아니라 확인 중이다', async () => {
    const response = workBoardResponse([]);
    const unset = {
      ...response,
      businessAreas: response.businessAreas!.map((area) => ({
        ...area,
        source: 'unset' as const,
        eligibilityAreas: []
      }))
    };
    const view = await loadWorkPage(
      dependencies({ readBoard: async () => ({ kind: 'board', response: unset }) })
    );
    expect(view.kind).toBe('business-checking');
  });

  test('둘러볼 업체 번호가 틀리면 업체 없음이다', async () => {
    const view = await loadWorkPage(dependencies({ firm: 'abc' }));
    expect(view.kind).toBe('firm-not-found');
  });
});
