import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { describe, expect, test } from 'bun:test';

import { openingDayQueries } from '.';

describe('개찰일 목록 조회', () => {
  test('화면을 떠난 사이 목록이 지워져도 돌아온 화면은 앞 목록을 그대로 쓴다', () => {
    const client = new QueryClient();
    const options = { ...openingDayQueries.list(), enabled: false };
    const listed = { days: [] } as never;
    client.setQueryData(options.queryKey, listed);
    const observer = new QueryObserver(client, options);
    expect(observer.getCurrentResult().data).toBe(listed);

    client.removeQueries({ queryKey: options.queryKey });
    observer.setOptions(options);

    const { data, isPending } = observer.getCurrentResult();
    expect(data).toBe(listed);
    expect(isPending).toBe(false);
  });
});
