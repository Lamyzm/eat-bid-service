import { describe, expect, test } from 'bun:test';

import type { ContractRequest } from '../_transport/request-contract';
import { rankTodayWinnersWith } from './read-today-winners';

const meta = { asOf: '2026-11-23T01:42:00Z' };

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

describe('오늘 낙찰 업체 순위 읽기', () => {
  test('순위 칸만 덧붙여 묻고 받은 순위를 그대로 돌려준다', async () => {
    const winners = { rows: [] };
    const { request, queries } = requestDouble({ kind: 'results', winners, meta });
    expect(await rankTodayWinnersWith(request)).toEqual({ winners, meta } as never);
    expect(queries).toEqual([{ kind: 'results', include: ['winners'] }]);
  });

  test('물은 칸이 응답에 없으면 빈 순위로 꾸미지 않고 실패한다', async () => {
    const { request } = requestDouble({ kind: 'results', meta });
    await expect(rankTodayWinnersWith(request)).rejects.toThrow('winners');
  });
});
