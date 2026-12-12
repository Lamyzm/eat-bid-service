import { describe, expect, test } from 'bun:test';

import type { OperatorCustomerSharedCustomersV1Response } from '@/api/operator';

import { sharedBusinessOf } from './shared-business';

const retry = () => undefined;
const window = { fromMonth: '2026-01', throughMonth: '2026-12' };
const board = {
  window,
  businesses: [{ registeredBusinessId: '7' }]
} as unknown as OperatorCustomerSharedCustomersV1Response;

describe('사업장 한 곳의 함께 넣은 고객 몫', () => {
  test('읽는 중·실패는 그대로 넘긴다', () => {
    expect(sharedBusinessOf({ kind: 'reading' }, '7')).toEqual({ kind: 'reading' });
    expect(sharedBusinessOf({ kind: 'failed', retry }, '7')).toEqual({ kind: 'failed', retry });
  });

  test('판에 그 사업장이 있으면 기간과 함께 고르고, 없으면 다시 읽기를 주는 실패다', () => {
    expect(sharedBusinessOf({ kind: 'ready', board, retry }, '7')).toEqual({
      kind: 'ready',
      window,
      business: { registeredBusinessId: '7' } as never
    });
    expect(sharedBusinessOf({ kind: 'ready', board, retry }, '8')).toEqual({
      kind: 'failed',
      retry
    });
  });
});
