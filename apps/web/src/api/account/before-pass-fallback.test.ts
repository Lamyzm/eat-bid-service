import { describe, expect, test } from 'bun:test';

import { HttpProblemError } from '../_transport/http-problem';
import type { ContractRequest } from '../_transport/request-contract';
import { getMyAuctionOutcomeWith } from './my-auction';
import { getMyLedgerWith } from './my-results';

const response = { rows: [] };

/** `include`에 `before-pass`가 든 요청이면 그 상태의 Problem을 던지고, 아니면 응답을 돌려준다. */
function requestDouble(queries: unknown[], status: number): ContractRequest {
  return Object.assign(
    async (input: { readonly query?: { readonly include?: readonly string[] } }) => {
      queries.push(input.query);
      if (input.query?.include?.includes('before-pass') === true) {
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

const conditions = { month: null, businessIds: [], result: null } as const;

describe('before-pass를 모르는 옛 server의 400(#1150)', () => {
  test('내 공고 장부는 replay를 먼저 빼고 그래도 400이면 before-pass 없이 다시 읽으며 개찰 전 줄·개표판은 그대로 묻는다', async () => {
    const queries: unknown[] = [];
    const read = await getMyLedgerWith(requestDouble(queries, 400), { conditions });
    expect(read).toEqual({ kind: 'ledger', response } as never);
    expect(queries.map((query) => (query as { include?: unknown }).include)).toEqual([
      ['before-opening', 'opening-day', 'before-pass', 'replay'],
      ['before-opening', 'opening-day', 'before-pass'],
      ['before-opening', 'opening-day']
    ]);
  });

  test('공고 결과는 include 없이 한 번 다시 읽는다', async () => {
    const queries: unknown[] = [];
    const read = await getMyAuctionOutcomeWith(requestDouble(queries, 400), { auctionId: '7' });
    expect(read).toEqual({ kind: 'outcome', response } as never);
    expect(queries).toEqual([{ include: ['before-pass'] }, undefined]);
  });

  test('400이 아닌 실패는 다시 읽지 않고 그대로 던진다', async () => {
    const queries: unknown[] = [];
    expect(
      getMyAuctionOutcomeWith(requestDouble(queries, 503), { auctionId: '7' })
    ).rejects.toBeInstanceOf(HttpProblemError);
    expect(getMyLedgerWith(requestDouble(queries, 503), { conditions })).rejects.toBeInstanceOf(
      HttpProblemError
    );
  });
});
