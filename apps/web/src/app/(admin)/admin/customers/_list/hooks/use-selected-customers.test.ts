import { describe, expect, test } from 'bun:test';
import { act, renderHook } from '@testing-library/react';

import { customerRow } from '@/app/(admin)/admin/customers/__fixtures__/customers';

import { useSelectedCustomers } from './use-selected-customers';

const one = customerRow({ workspaceId: '7' });
const two = customerRow({ workspaceId: '8' });

function show(viewKey: string, rows = [one, two]) {
  const hook = renderHook((props) => useSelectedCustomers(props.viewKey, props.rows), {
    initialProps: { viewKey, rows }
  });
  const ids = () => hook.result.current.selected.map((customer) => customer.workspaceId);
  return { ...hook, ids };
}

describe('일괄 연장에 고른 고객', () => {
  test('고르면 더하고 풀면 그 고객만 뺀다', () => {
    const { result, ids } = show('전체');
    act(() => result.current.select(['7', '8'], true));
    act(() => result.current.select(['7'], false));
    expect(ids()).toEqual(['8']);
  });

  test('보는 조건이 바뀌면 고른 고객을 비우고, 아무도 고르지 않고 앞 조건으로 돌아와도 되살리지 않는다', () => {
    const { result, rerender, ids } = show('전체');
    act(() => result.current.select(['7'], true));
    rerender({ viewKey: '만료 7일 전', rows: [one, two] });
    expect(ids()).toEqual([]);
    rerender({ viewKey: '전체', rows: [one, two] });
    expect(ids()).toEqual([]);
  });

  test('앞 조건의 줄에서 고른 고객은 새 줄이 와서 화면에 없으면 고른 것이 아니다', () => {
    const { result, rerender, ids } = show('만료 7일 전');
    act(() => result.current.select(['7', '8'], true));
    rerender({ viewKey: '만료 7일 전', rows: [two] });
    expect(ids()).toEqual(['8']);
  });

  test('앞 조건에서 시작한 일이 늦게 끝나 고른 것을 바꿔도 지금 고른 고객은 그대로다', () => {
    const { result, rerender, ids } = show('전체');
    const late = result.current.select;
    rerender({ viewKey: '이용 중', rows: [one, two] });
    act(() => result.current.select(['8'], true));
    act(() => late(['8'], false));
    expect(ids()).toEqual(['8']);
  });
});
