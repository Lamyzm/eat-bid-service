import { describe, expect, test } from 'bun:test';

import { HttpProblemError } from '../_transport/http-problem';
import type { ContractRequest } from '../_transport/request-contract';
import { getOrganizationAuctionLedgerWith } from './get-organization-auction-ledger';

const response = { rows: [] };

/** `failWith`에 든 include로 부르면 그 상태의 Problem을 던지고, 아니면 장부를 돌려준다. */
function requestDouble(
  queries: unknown[],
  failWith: { readonly include: string; readonly status: number } | null
): ContractRequest {
  return Object.assign(
    async (input: { readonly query: { readonly include?: string } }) => {
      queries.push(input.query);
      if (failWith !== null && input.query.include === failWith.include) {
        throw new HttpProblemError({
          type: 'about:blank',
          title: 'test',
          status: failWith.status,
          code: 'VALIDATION_ERROR',
          requestId: 'test-request'
        } as never);
      }
      return response;
    },
    { isProblem: (error: unknown): error is HttpProblemError => error instanceof HttpProblemError }
  ) as unknown as ContractRequest;
}

describe('기관별 장부 조회 adapter', () => {
  test('winner-party를 모르는 옛 server의 400이면 winner로 한 번 다시 읽는다', async () => {
    const queries: unknown[] = [];
    const read = await getOrganizationAuctionLedgerWith(
      requestDouble(queries, { include: 'winner-party', status: 400 }),
      { organizationId: '41', include: 'winner-party' }
    );
    expect(read).toEqual({ kind: 'ledger', response } as never);
    expect(queries).toEqual([{ include: 'winner-party' }, { include: 'winner' }]);
  });

  test('winner로 부른 400과 다른 실패는 다시 읽지 않고 그대로 던진다', async () => {
    const queries: unknown[] = [];
    expect(
      getOrganizationAuctionLedgerWith(requestDouble(queries, { include: 'winner', status: 400 }), {
        organizationId: '41',
        include: 'winner'
      })
    ).rejects.toBeInstanceOf(HttpProblemError);
    expect(
      getOrganizationAuctionLedgerWith(
        requestDouble(queries, { include: 'winner-party', status: 503 }),
        { organizationId: '41', include: 'winner-party' }
      )
    ).rejects.toBeInstanceOf(HttpProblemError);
  });

  test('다시 계산한 값을 물으면 include를 거듭 보내고, 묻지 않으면 옛 server가 받는 한 값 꼴 그대로다', async () => {
    const queries: unknown[] = [];
    await getOrganizationAuctionLedgerWith(requestDouble(queries, null), {
      organizationId: '41',
      include: 'winner-party',
      replay: true
    });
    await getOrganizationAuctionLedgerWith(requestDouble(queries, null), {
      organizationId: '41',
      include: 'winner-party'
    });
    expect(queries).toEqual([{ include: ['winner-party', 'replay'] }, { include: 'winner-party' }]);
  });
});
