import { describe, expect, test } from 'bun:test';
import { act, renderHook } from '@testing-library/react';

import { customerRow } from '@/app/(admin)/admin/customers/__fixtures__/customers';

import { useSelectedCustomers } from './use-selected-customers';

const one = customerRow({ workspaceId: '7' });
const two = customerRow({ workspaceId: '8' });

function show(viewKey: string) {
  const hook = renderHook((key: string) => useSelectedCustomers(key), { initialProps: viewKey });
  const ids = () => [...hook.result.current.selected.keys()];
  return { ...hook, ids };
}

describe('일괄 연장에 고른 고객', () => {
  test('고르면 더하고 풀면 그 고객만 뺀다', () => {
    const { result, ids } = show('전체');
    act(() => result.current.select([one, two], true));
    act(() => result.current.select([one], false));
    expect(ids()).toEqual(['8']);
    act(() => result.current.clear());
    expect(ids()).toEqual([]);
  });

  test('보는 조건이 바뀌면 고른 고객을 비우고, 앞 조건으로 돌아와도 되살리지 않는다', () => {
    const { result, rerender, ids } = show('전체');
    act(() => result.current.select([one], true));
    rerender('만료 7일 전');
    expect(ids()).toEqual([]);
    act(() => result.current.select([two], true));
    expect(ids()).toEqual(['8']);
    rerender('전체');
    expect(ids()).toEqual([]);
  });
});
