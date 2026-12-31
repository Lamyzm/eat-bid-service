import { expect, test } from 'bun:test';
import { QueryClient } from '@tanstack/react-query';

import { queryFreshness } from '@/shared/lib/time-policy';

import { HttpProblemError } from '../_transport/http-problem';
import type { ContractRequest } from '../_transport/request-contract';
import { createMyNoticeQueries, knownNoticeValues, myNoticeQueryKeys } from './notice-queries';
import { listMyEnteredAuctionsWith } from './notices';
import { unopenedValuePolicy } from './queries';

const scope = { principalId: '11', workspaceId: '21' };

test('이미 읽은 값은 같은 사업장으로 읽은 것만 찾는다. 전체와 한 곳, 두 곳은 서로의 값을 쓰지 않는다', () => {
  const cache = new QueryClient();
  const picks = [[], ['1'], ['1', '2'], ['12']];
  for (const picked of picks)
    cache.setQueryData(myNoticeQueryKeys.values(scope, picked, ['900']), picked.join('+'));
  for (const picked of picks)
    expect(
      cache
        .getQueriesData({ queryKey: myNoticeQueryKeys.valuesOf(scope, picked) })
        .map(([, read]) => read)
    ).toEqual([picked.join('+')]);
});

test('이미 읽은 값은 나중에 받은 답의 줄이 뒤에 오고, 못 받은 답은 뺀다', () => {
  const cache = new QueryClient();
  const read = (ids: readonly string[], updatedAt: number, data: unknown) =>
    cache.setQueryData(myNoticeQueryKeys.values(scope, ['1'], ids), data as never, { updatedAt });
  const values = (...auctionIds: string[]) => ({
    kind: 'values',
    response: { rows: auctionIds.map((auctionId) => ({ auctionId })) }
  });
  read(['900', '901'], 2_000, values('900', '901'));
  read(['900'], 1_000, values('900'));
  read(['902'], 3_000, { kind: 'forbidden' });
  expect(knownNoticeValues(cache, scope, ['1']).map(({ auctionId }) => auctionId)).toEqual([
    '900',
    '900',
    '901'
  ]);
});

test('열지 않은 공고가 남은 답만 바로 낡고, 나머지는 1분 동안 다시 묻지 않는다', () => {
  const staleFor = (state: string) =>
    unopenedValuePolicy.staleTime({
      state: {
        data: {
          kind: 'values',
          response: { rows: [{ businesses: [{ cell: { state: 'value' } }, { cell: { state } }] }] }
        } as never
      }
    });
  expect(staleFor('not-opened')).toBe(queryFreshness.unopenedValue);
  expect(staleFor('value')).toBe(queryFreshness.standard);
  expect(unopenedValuePolicy.staleTime({ state: { data: undefined } })).toBe(
    queryFreshness.standard
  );
});

test('사업장을 고른 차례가 달라도 같은 물음이다', () => {
  expect(myNoticeQueryKeys.values(scope, ['2', '1'], ['900'])).toEqual(
    myNoticeQueryKeys.values(scope, ['1', '2'], ['900'])
  );
});

/** 그 HTTP 상태의 Problem으로만 답한다. */
const failing = (status: number) =>
  Object.assign(
    async () => {
      throw new HttpProblemError({
        type: 'about:blank',
        title: 'test',
        status,
        code: 'TEST',
        requestId: 'test-request'
      } as never);
    },
    { isProblem: (error: unknown) => error instanceof HttpProblemError }
  ) as unknown as ContractRequest;

test('사업장을 바꾸면 앞 사업장의 넣음을 이어 보이지 않는다', () => {
  const queries = createMyNoticeQueries(failing(503));
  const [first, second] = [['1'], ['2']].map((picked) => queries.entered(scope, picked));
  expect(first!.queryKey).not.toEqual(second!.queryKey);
  expect(second!).not.toHaveProperty('placeholderData');
});

test('남의 사업장(403)으로 물은 넣은 공고는 결과 값으로, 그 밖의 실패는 예외로 돌려준다', async () => {
  const ask = (status: number) =>
    listMyEnteredAuctionsWith(failing(status), { businessIds: ['3'] }).catch(
      (error: unknown) => error
    );
  expect(await ask(403)).toEqual({ kind: 'forbidden' });
  expect(await ask(503)).toBeInstanceOf(HttpProblemError);
});
