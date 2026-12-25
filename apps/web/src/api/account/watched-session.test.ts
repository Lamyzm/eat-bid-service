import { describe, expect, test } from 'bun:test';
import { QueryClient, QueryObserver } from '@tanstack/react-query';

import { accountQueryKeys } from './queries';
import { watchedSession, watchSession } from './watched-session';

const session = (principalId: string) => ({ state: 'active', principalId }) as never;

/** 계정 자리처럼 그 주체의 세션을 보고 있는 화면이다. 새로 묻지 않는다. */
function seat(client: QueryClient, subject: string) {
  return new QueryObserver(client, {
    queryKey: accountQueryKeys.session(subject),
    queryFn: () => new Promise<never>(() => undefined),
    staleTime: Number.POSITIVE_INFINITY
  }).subscribe(() => undefined);
}

describe('계정 자리가 보고 있는 세션', () => {
  test('보고 있는 화면이 없으면 캐시에 답이 있어도 쓰지 않는다', () => {
    const client = new QueryClient();
    client.setQueryData(accountQueryKeys.session('subject-1'), session('11'));
    expect(watchedSession(client)).toBeUndefined();
  });

  test('계정을 바꿔 앞 계정의 답이 남아 있어도 지금 보고 있는 계정의 답을 준다', () => {
    const client = new QueryClient();
    client.setQueryData(accountQueryKeys.session('subject-1'), session('11'));
    client.setQueryData(accountQueryKeys.session('subject-2'), session('22'));
    const leave = seat(client, 'subject-2');
    expect(watchedSession(client)).toEqual(session('22'));
    leave();
  });

  test('보고 있지만 아직 답이 없으면 없다고 한다', () => {
    const client = new QueryClient();
    const leave = seat(client, 'subject-3');
    expect(watchedSession(client)).toBeUndefined();
    leave();
  });

  test('세션이 바뀌면 알리고, 다른 자료가 바뀐 소식은 거른다', async () => {
    const client = new QueryClient();
    let told = 0;
    const leave = watchSession(client, () => (told += 1));
    const later = () => new Promise((resolve) => setTimeout(resolve, 0));
    client.setQueryData(['work'], { items: [] });
    await later();
    expect(told).toBe(0);
    client.setQueryData(accountQueryKeys.session('subject-1'), session('11'));
    await later();
    expect(told).toBeGreaterThan(0);
    leave();
    const before = told;
    client.setQueryData(accountQueryKeys.session('subject-1'), session('12'));
    await later();
    expect(told).toBe(before);
  });
});
