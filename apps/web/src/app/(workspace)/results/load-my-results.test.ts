import { describe, expect, test } from 'bun:test';

import type { MyLedgerConditions, MyLedgerRead } from '@/api/account';
import type { MyBusinessesRead } from '@/api/account/server';

import { myLedgerResponse } from './__fixtures__/my-results';
import { loadMyResults } from './load-my-results';

const ids = ['7'];
const listed = {
  kind: 'businesses',
  response: { businesses: [{ businessId: '7', supplierLabel: '오뚜기축산' }] }
} as unknown as MyBusinessesRead;
const readBusinesses = async () => listed;
function readLedger(asked: MyLedgerConditions[]) {
  return async (conditions: MyLedgerConditions): Promise<MyLedgerRead> => {
    asked.push(conditions);
    return {
      kind: 'ledger',
      response: myLedgerResponse({
        businessIds: [...conditions.businessIds],
        allBusinessIds: ids,
        month: conditions.month,
        result: conditions.result,
        q: conditions.q,
        cursor: null,
        ids: []
      })
    };
  };
}

describe('결과 내 공고 첫 읽기', () => {
  test('이번 달·칩 없음이면 장부를 한 번만 읽고 오늘 줄은 그 응답을 함께 쓴다', async () => {
    const asked: MyLedgerConditions[] = [];
    const view = await loadMyResults({
      conditions: { month: null, businessIds: [], result: null, q: null },
      readLedger: readLedger(asked),
      readBusinesses
    });
    expect(view.kind).toBe('ready');
    if (view.kind === 'ready') expect(view.reads.today).toBeNull();
    expect(asked).toHaveLength(1);
  });

  test('다른 달이나 칩을 골랐으면 오늘 줄을 위해 이번 달 장부를 따로 읽는다', async () => {
    const asked: MyLedgerConditions[] = [];
    const view = await loadMyResults({
      conditions: { month: '2026-11', businessIds: ['7'], result: 'won', q: null },
      readLedger: readLedger(asked),
      readBusinesses
    });
    expect(view.kind).toBe('ready');
    expect(asked).toContainEqual({ month: null, businessIds: ['7'], result: null, q: null });
  });

  test('403은 권한 없음, 사업장이 없으면 사업장 없음, 던지면 실패다', async () => {
    const conditions = { month: null, businessIds: [], result: null, q: null };
    expect(
      (
        await loadMyResults({
          conditions,
          readLedger: async () => ({ kind: 'forbidden' }),
          readBusinesses
        })
      ).kind
    ).toBe('forbidden');
    const none = {
      kind: 'businesses',
      response: { businesses: [] }
    } as unknown as MyBusinessesRead;
    expect(
      (
        await loadMyResults({
          conditions,
          readLedger: readLedger([]),
          readBusinesses: async () => none
        })
      ).kind
    ).toBe('no-business');
    expect(
      (
        await loadMyResults({
          conditions,
          readLedger: async () => {
            throw new Error('끊김');
          },
          readBusinesses
        })
      ).kind
    ).toBe('failed');
  });
});
