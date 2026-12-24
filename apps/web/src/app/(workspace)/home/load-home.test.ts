import { describe, expect, test } from 'bun:test';

import type { CurrentSessionRead } from '@/api/account/server';

import { homeResponse } from './__fixtures__/home';
import { loadHome, type HomeDependencies } from './load-home';

const active = {
  kind: 'session',
  response: { state: 'active', principalId: '11', workspace: { workspaceId: '22' } }
} as unknown as CurrentSessionRead;

const home = { kind: 'home' as const, response: homeResponse() };
const ranking = { kind: 'ranking' as const, response: {} as never };
const listed = { kind: 'businesses' as const, response: { items: [] } as never };

function dependencies(input: Partial<HomeDependencies> = {}): HomeDependencies {
  return {
    businessIds: ['7', '3'],
    readHome: async () => home,
    readRanking: async () => ranking,
    readBusinesses: async () => listed,
    readSession: async () => active,
    ...input
  };
}

describe('홈 첫 읽기', () => {
  test('네 읽기를 서로 기다리지 않고 한꺼번에 시작하고 고른 사업장을 그대로 넘긴다', async () => {
    const started: string[] = [];
    const gate = Promise.withResolvers<void>();
    const hold =
      <Read>(name: string, read: Read) =>
      async (businessIds: readonly string[] = []) => {
        started.push([name, ...businessIds].join(' '));
        await gate.promise;
        return read;
      };
    const loading = loadHome(
      dependencies({
        readHome: hold('home', home),
        readRanking: hold('ranking', ranking),
        readBusinesses: hold('businesses', listed),
        readSession: hold('session', active)
      })
    );
    expect(started).toEqual(['home 7 3', 'ranking 7 3', 'businesses', 'session']);
    gate.resolve();
    expect(await loading).toEqual({
      kind: 'ready',
      scope: { principalId: '11', workspaceId: '22' },
      reads: { home, ranking, businesses: listed.response }
    });
  });

  test('한 읽기가 실패해도 나머지는 넘기고, 못 읽은 답을 빈 답으로 메우지 않는다', async () => {
    const load = await loadHome(
      dependencies({
        readHome: async () => Promise.reject(new Error('503')),
        readBusinesses: async () => ({ kind: 'forbidden' }) as never
      })
    );
    expect(load).toMatchObject({ kind: 'ready', reads: { home: null, ranking, businesses: null } });
  });

  test('주소의 사업장이 이 계정의 것이 아니면 칸을 그리지 않는다', async () => {
    const forbidden = { kind: 'forbidden' as const };
    expect(await loadHome(dependencies({ readRanking: async () => forbidden }))).toEqual(forbidden);
    expect(await loadHome(dependencies({ readHome: async () => forbidden }))).toEqual(forbidden);
  });

  test('어느 계정인지 모르면 실패다', async () => {
    const load = await loadHome(
      dependencies({ readSession: async () => Promise.reject(new Error('timeout')) })
    );
    expect(load).toEqual({ kind: 'failed' });
  });
});
