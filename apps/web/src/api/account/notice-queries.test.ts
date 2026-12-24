import { expect, test } from 'bun:test';
import { QueryClient } from '@tanstack/react-query';

import { myNoticeQueryKeys } from './notice-queries';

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

test('사업장을 고른 차례가 달라도 같은 물음이다', () => {
  expect(myNoticeQueryKeys.values(scope, ['2', '1'], ['900'])).toEqual(
    myNoticeQueryKeys.values(scope, ['1', '2'], ['900'])
  );
});
