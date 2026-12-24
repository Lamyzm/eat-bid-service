import { describe, expect, test } from 'bun:test';

import { HttpProblemError } from '../_transport/http-problem';
import type { ContractRequest } from '../_transport/request-contract';
import { getFirmProfileWith } from './get-firm-profile';
import { searchFirmsWith } from './search-firms';

type Query = { readonly include?: readonly string[]; readonly cursor?: string };

const response = { state: 'no-pass' };

/** `refuses`가 참인 요청이면 그 상태의 Problem을 던지고, 아니면 응답을 돌려준다. */
function requestDouble(
  queries: Query[],
  status: number,
  refuses: (query: Query) => boolean
): ContractRequest {
  return Object.assign(
    async (input: { readonly query: Query }) => {
      queries.push(input.query);
      if (refuses(input.query)) {
        throw new HttpProblemError({
          type: 'about:blank',
          title: 'test',
          status,
          code: 'VALIDATION_ERROR',
          requestId: 'test-request'
        } as never);
      }
      return response;
    },
    { isProblem: (error: unknown): error is HttpProblemError => error instanceof HttpProblemError }
  ) as unknown as ContractRequest;
}

const asksCollected = (query: Query) => query.include?.includes('collected') === true;
const always = () => true;

describe('collected를 모르는 옛 server의 400(#1359)', () => {
  test('업체 찾기는 collected만 빼고 다시 읽어 주로 낸 지역은 그대로 받는다', async () => {
    const queries: Query[] = [];
    const read = await searchFirmsWith(requestDouble(queries, 400, asksCollected), {
      q: '가람',
      include: ['main-area', 'collected']
    });
    expect(read).toEqual({ kind: 'page', response } as never);
    expect(queries).toEqual([
      { q: '가람', include: ['main-area', 'collected'] },
      { q: '가람', include: ['main-area'] }
    ] as never);
  });

  test('업체 찾기는 다시 읽어도 400이고 커서가 있으면 사라진 커서로 답한다', async () => {
    const queries: Query[] = [];
    const read = await searchFirmsWith(requestDouble(queries, 400, always), {
      q: '가람',
      cursor: '7',
      include: ['main-area', 'collected']
    });
    expect(read).toEqual({ kind: 'stale-cursor' });
    expect(queries).toHaveLength(2);
  });

  test('업체 상세는 collected만 빼고 다시 읽고 남는 덧붙임이 없으면 include를 보내지 않는다', async () => {
    const queries: Query[] = [];
    const double = requestDouble(queries, 400, asksCollected);
    const supplierPartyId = '7';
    await getFirmProfileWith(double, {
      supplierPartyId,
      query: { bundle: 'most-entered', include: ['top-details', 'collected'] }
    });
    await getFirmProfileWith(double, {
      supplierPartyId,
      query: { bundle: 'most-entered', include: ['collected'] }
    });
    expect(queries.map((query) => query.include)).toEqual([
      ['top-details', 'collected'],
      ['top-details'],
      ['collected'],
      undefined
    ]);
  });

  test('업체 상세는 다시 읽어도 400이면 거절된 범위로 답한다', async () => {
    const queries: Query[] = [];
    const read = await getFirmProfileWith(requestDouble(queries, 400, always), {
      supplierPartyId: '7',
      query: { bundle: 'most-entered', include: ['collected'] }
    });
    expect(read).toEqual({ kind: 'invalid-scope' });
    expect(queries).toHaveLength(2);
  });

  test('400이 아닌 실패는 다시 읽지 않고 그대로 던진다', async () => {
    const queries: Query[] = [];
    const double = requestDouble(queries, 503, always);
    await expect(
      searchFirmsWith(double, { q: '가람', include: ['collected'] })
    ).rejects.toBeInstanceOf(HttpProblemError);
    await expect(
      getFirmProfileWith(double, {
        supplierPartyId: '7',
        query: { bundle: 'most-entered', include: ['collected'] }
      })
    ).rejects.toBeInstanceOf(HttpProblemError);
    expect(queries).toHaveLength(2);
  });
});
