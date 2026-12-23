import { describe, expect, test } from 'bun:test';

import type { ContractRequest } from '../_transport/request-contract';
import {
  ALL_NOTICES,
  countTodayItemsWith,
  listRecentNoticesWith,
  listRecentResultsWith,
  rankTodayWinnersWith
} from './read-today-intake';

const meta = { asOf: '2026-11-23T01:42:00Z' };
const bySido = { sidos: [], unknownRegionCount: 0 };
const recent = { total: 0, rows: [], lastNoticeDay: null };

/** 물은 query를 적고 준 응답을 돌려준다. */
function requestDouble(response: unknown) {
  const queries: unknown[] = [];
  const request = Object.assign(
    async (input: { readonly query?: unknown }) => {
      queries.push(input.query);
      return response;
    },
    { isProblem: () => false }
  ) as unknown as ContractRequest;
  return { request, queries };
}

describe('홈 전국 칸의 오늘 수집 읽기', () => {
  test('거르지 않은 최근 공고는 시도·품목·찾기 글을 묻지 않는다', async () => {
    const { request, queries } = requestDouble({ kind: 'notices', recent, bySido, meta });
    const read = await listRecentNoticesWith(request, ALL_NOTICES);
    expect(queries).toEqual([{ kind: 'notices', include: ['recent', 'item'] }]);
    expect(read).toEqual({ asked: ALL_NOTICES, recent, bySido, meta } as never);
  });

  test('품목·시도·찾기 글을 고르면 함께 묻고 찾기 글의 앞뒤 빈칸은 뺀다', async () => {
    const { request, queries } = requestDouble({ kind: 'notices', recent, bySido, meta });
    const read = await listRecentNoticesWith(request, { sido: '612', item: '육류', q: ' 해솔 ' });
    expect(read.asked).toEqual({ sido: '612', item: '육류', q: '해솔' });
    expect(queries).toEqual([
      { kind: 'notices', include: ['recent', 'item'], sido: '612', items: ['육류'], q: '해솔' }
    ]);
  });

  test('품목 미표시는 품목 이름이 아니라 품목 없는 공고만 묻는다', async () => {
    const { request, queries } = requestDouble({ kind: 'notices', recent, bySido, meta });
    await listRecentNoticesWith(request, { sido: null, item: 'unknown', q: '' });
    expect(queries).toEqual([
      { kind: 'notices', include: ['recent', 'item'], itemUnknown: 'only' }
    ]);
  });

  test('최근 결과는 고른 시도만 더해 묻는다', async () => {
    const { request, queries } = requestDouble({ kind: 'results', recent, bySido, meta });
    await listRecentResultsWith(request, { sido: null });
    await listRecentResultsWith(request, { sido: '612' });
    expect(queries).toEqual([
      { kind: 'results', include: ['recent'] },
      { kind: 'results', include: ['recent'], sido: '612' }
    ]);
  });

  test('물은 칸이 응답에 없으면 빈 목록으로 꾸미지 않고 실패한다', async () => {
    const notices = requestDouble({ kind: 'notices', bySido, meta }).request;
    const results = requestDouble({ kind: 'results', bySido, meta }).request;
    await expect(listRecentNoticesWith(notices, ALL_NOTICES)).rejects.toThrow('recent');
    await expect(listRecentResultsWith(results, { sido: null })).rejects.toThrow('recent');
    await expect(countTodayItemsWith(notices)).rejects.toThrow('item-counts');
    await expect(rankTodayWinnersWith(results)).rejects.toThrow('winners');
  });
});
