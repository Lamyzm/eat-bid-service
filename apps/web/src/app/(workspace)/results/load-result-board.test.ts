import { describe, expect, test } from 'bun:test';

import type { ResultPeriodsRead, ResultScope } from '@/api/account';
import type { CurrentSessionRead } from '@/api/account/server';

import { loadResultBoard, type ResultBoardDependencies } from './load-result-board';

const active = {
  kind: 'session',
  response: { state: 'active', principalId: '11', workspace: { workspaceId: '22' } }
} as unknown as CurrentSessionRead;
const listed = { kind: 'businesses', response: { businesses: [{ businessId: '7' }] } } as never;
const span = ({ fromMonth, throughMonth }: ResultScope) => `${fromMonth}~${throughMonth}`;

/** 적은 달에만 넣은 공고가 있는 계정이다. */
function board(entered: readonly string[], input: Partial<ResultBoardDependencies> = {}) {
  const calls: string[] = [];
  const dependencies: ResultBoardDependencies = {
    businessIds: [],
    period: null,
    thisMonth: '2026-12',
    readPeriods: async (scope, detail) => {
      calls.push(`${detail} ${span(scope)}`);
      const months = entered
        .filter((month) => month >= scope.fromMonth && month <= scope.throughMonth)
        .map((month) => ({ month, figures: { entered: 1 } }));
      return { kind: 'periods', response: { months } } as unknown as ResultPeriodsRead;
    },
    readMethods: async () => ({ kind: 'methods', response: {} }) as never,
    readWinners: async () => ({ kind: 'ranking', response: {} }) as never,
    readAuctions: async () => ({ kind: 'auctions', response: {} }) as never,
    readBusinesses: async () => listed,
    readSession: async () => active,
    readMarks: async () => ({}) as never,
    ...input
  };
  return { calls, load: () => loadResultBoard(dependencies) };
}

describe('결과 펼침판 첫 읽기', () => {
  test('이번 달에 넣은 공고가 있으면 이번 달을 열고 두 번 읽지 않는다', async () => {
    const { calls, load } = board(['2026-11', '2026-12']);
    expect(await load()).toMatchObject({
      kind: 'ready',
      owner: { principalId: '11', workspaceId: '22' },
      landingMonth: '2026-12',
      scope: { fromMonth: '2026-12', throughMonth: '2026-12' },
      recentScope: { fromMonth: '2026-01', throughMonth: '2026-12' }
    });
    expect(calls).toEqual(['months 2026-01~2026-12', 'face 2026-12~2026-12']);
  });

  test('이번 달이 비었으면 넣은 공고가 있는 가장 최근 달로 다시 읽는다', async () => {
    const { calls, load } = board(['2026-08', '2026-10']);
    expect(await load()).toMatchObject({
      kind: 'ready',
      landingMonth: '2026-10',
      scope: { fromMonth: '2026-10', throughMonth: '2026-10' }
    });
    expect(calls.at(-1)).toBe('face 2026-10~2026-10');
  });

  test('한 해 넘게 쉬었으면 전체 기록에서 마지막 달을 찾는다', async () => {
    const { load } = board(['2024-03']);
    expect(await load()).toMatchObject({ kind: 'ready', landingMonth: '2024-03' });
  });

  test('주소가 고른 기간을 열고, 아직 오지 않은 달은 이번 달로 읽는다', async () => {
    const year = board(['2026-10'], { period: { kind: 'year', year: '2025' } });
    expect(await year.load()).toMatchObject({
      landingMonth: '2026-10',
      scope: { fromMonth: '2025-01', throughMonth: '2025-12' }
    });
    const ahead = board(['2026-12'], { period: { kind: 'month', month: '2027-05' } });
    expect(await ahead.load()).toMatchObject({ scope: { fromMonth: '2026-12' } });
  });

  test('넣은 공고가 없는 계정과 등록한 사업장이 없는 계정을 가른다', async () => {
    expect(await board([]).load()).toMatchObject({ kind: 'blank', reason: 'no-entries' });
    const none = { kind: 'businesses', response: { businesses: [] } } as never;
    expect(await board([], { readBusinesses: async () => none }).load()).toMatchObject({
      kind: 'blank',
      reason: 'no-business'
    });
  });

  test('사업장을 골라 보다가 기록이 없는 곳을 고르면 빈 계정으로 보지 않는다', async () => {
    const { load } = board([], { businessIds: ['7'] });
    expect(await load()).toMatchObject({ kind: 'ready', landingMonth: '2026-12' });
  });

  test('최근 달을 못 읽었으면 넣은 적이 없다고 말하지 않는다', async () => {
    const { load } = board([], { readPeriods: async () => Promise.reject(new Error('503')) });
    expect(await load()).toMatchObject({ kind: 'ready', reads: { recent: null, periods: null } });
  });

  test('한 칸의 읽기가 실패해도 나머지는 넘긴다', async () => {
    const { load } = board(['2026-12'], {
      readWinners: async () => Promise.reject(new Error('503'))
    });
    expect(await load()).toMatchObject({
      kind: 'ready',
      reads: { winners: null, methods: { kind: 'methods' }, auctions: { kind: 'auctions' } }
    });
  });

  test('주소의 사업장이 이 계정의 것이 아니면 칸을 그리지 않고, 계정을 모르면 실패다', async () => {
    const forbidden = { kind: 'forbidden' as const };
    expect(await board([], { readMethods: async () => forbidden }).load()).toEqual(forbidden);
    expect(
      await board(['2026-12'], { readSession: async () => Promise.reject(new Error('x')) }).load()
    ).toEqual({ kind: 'failed' });
  });
});
