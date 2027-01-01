import { describe, expect, test } from 'bun:test';

import { listOrganizationRoundsWith } from '../organizations/list-organization-rounds';
import { HttpProblemError } from '../_transport/http-problem';
import type { ContractRequest } from '../_transport/request-contract';
import { listAuctionRostersWith } from './list-auction-rosters';

const response = { rows: [] };

/** 하한미달 판정을 물으면 그 상태의 Problem을 던지고, 아니면 답을 돌려준다. */
function requestDouble(queries: unknown[], status: number | null): ContractRequest {
  return Object.assign(
    async ({ query }: { readonly query: { readonly include?: readonly string[] } }) => {
      queries.push(query);
      if (status !== null && query.include?.includes('below-floor') === true)
        throw new HttpProblemError({
          type: 'about:blank',
          title: 'test',
          status,
          code: 'VALIDATION_ERROR',
          requestId: 'test-request'
        } as never);
      return response;
    },
    { isProblem: (error: unknown): error is HttpProblemError => error instanceof HttpProblemError }
  ) as unknown as ContractRequest;
}

const roundsInput = {
  organizationId: '41',
  query: { period: '24m' as const, include: ['points' as const, 'below-floor' as const] }
};

describe('명단의 하한미달 판정 조회', () => {
  test('명단과 지난 회차의 점은 서버의 하한미달 판정을 함께 묻는다', async () => {
    const queries: unknown[] = [];
    expect(await listAuctionRostersWith(requestDouble(queries, null), { ids: ['8101'] })).toEqual(
      response as never
    );
    await listOrganizationRoundsWith(requestDouble(queries, null), roundsInput);
    expect(queries).toEqual([
      { ids: ['8101'], include: ['below-floor'] },
      { period: '24m', include: ['points', 'below-floor'] }
    ]);
  });

  test('판정을 모르는 옛 서버의 400이면 판정만 빼고 한 번 다시 읽는다', async () => {
    const queries: unknown[] = [];
    await listAuctionRostersWith(requestDouble(queries, 400), { ids: ['8101'] });
    await listOrganizationRoundsWith(requestDouble(queries, 400), roundsInput);
    expect(queries).toEqual([
      { ids: ['8101'], include: ['below-floor'] },
      { ids: ['8101'] },
      { period: '24m', include: ['points', 'below-floor'] },
      { period: '24m', include: ['points'] }
    ]);
  });

  test('의존성 실패는 다시 묻지 않고 그대로 던진다', async () => {
    const queries: unknown[] = [];
    const failures = [
      await listAuctionRostersWith(requestDouble(queries, 503), { ids: ['8101'] }).catch(
        (error: unknown) => error
      ),
      await listOrganizationRoundsWith(requestDouble(queries, 503), roundsInput).catch(
        (error: unknown) => error
      )
    ];
    expect(failures.every((failure) => failure instanceof HttpProblemError)).toBe(true);
    expect(queries).toHaveLength(2);
  });
});
