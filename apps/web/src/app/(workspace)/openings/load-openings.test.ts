import { describe, expect, test } from 'bun:test';

import type { CurrentSessionRead } from '@/api/account';

import { loadOpenings, type OpeningsDependencies } from './load-openings';

const active = {
  kind: 'session',
  response: { state: 'active', principalId: '11', workspace: { workspaceId: '22' } }
} as unknown as CurrentSessionRead;

const load = (over: Partial<OpeningsDependencies> = {}) =>
  loadOpenings({
    businessIds: ['7'],
    readDates: async () => ({ days: [] }) as never,
    readMyDates: async () => ({ kind: 'days', response: { days: [] } }) as never,
    readBusinesses: async () => ({ kind: 'businesses', response: { businesses: [] } }) as never,
    readSession: async () => active,
    readMarks: async () => ({}) as never,
    ...over
  });
const fail = async (): Promise<never> => {
  throw new Error('읽지 못함');
};

describe('전국 개찰 첫 읽기', () => {
  test('읽은 것을 계정과 고른 사업장과 함께 넘긴다', async () => {
    const asked: (readonly string[])[] = [];
    const loaded = await load({
      readMyDates: async (businessIds) => {
        asked.push(businessIds);
        return { kind: 'days', response: { days: [] } } as never;
      }
    });
    expect(asked).toEqual([['7']]);
    expect(loaded).toMatchObject({
      kind: 'ready',
      owner: { principalId: '11', workspaceId: '22' },
      businessIds: ['7']
    });
  });

  test('못 읽은 것만 비우고 나머지로 연다', async () => {
    const loaded = await load({ readDates: fail, readMarks: fail });
    expect(loaded).toMatchObject({
      kind: 'ready',
      reads: { dates: null, marks: null, businesses: { businesses: [] } }
    });
  });

  test('다른 계정의 사업장이면 볼 수 없다고 하고, 계정을 모르면 실패로 둔다', async () => {
    expect(await load({ readMyDates: async () => ({ kind: 'forbidden' }) })).toEqual({
      kind: 'forbidden'
    });
    expect(await load({ readSession: fail })).toEqual({ kind: 'failed' });
  });
});
