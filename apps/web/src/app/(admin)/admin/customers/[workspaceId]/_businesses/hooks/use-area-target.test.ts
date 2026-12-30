import { afterEach, describe, expect, test } from 'bun:test';

import { renderHook } from '@testing-library/react';

import type { OperatorBusinessArea, OperatorCustomerBusiness } from '@/api/operator';

import type { Areas } from '../utils/present-tiles';
import { useAreaTarget } from './use-area-target';

const businesses = ['1', '2', '3'].map((registeredBusinessId) => ({
  registeredBusinessId
})) as unknown as OperatorCustomerBusiness[];
const areasWith = (unset: readonly string[]): Areas =>
  new Map(
    businesses.map(({ registeredBusinessId: id }) => [
      id,
      { source: unset.includes(id) ? 'unset' : 'operator' } as unknown as OperatorBusinessArea
    ])
  );

afterEach(() => {
  window.location.hash = '';
});

describe('할 일 링크로 열 사업장', () => {
  test('지역을 저장해 다음 사업장만 남아도 처음 연 사업장을 그대로 둔다', () => {
    window.location.hash = '#business-areas';
    const view = renderHook(({ areas }: { areas: Areas }) => useAreaTarget(businesses, areas), {
      initialProps: { areas: null as Areas }
    });
    expect(view.result.current).toBeNull();

    view.rerender({ areas: areasWith(['2', '3']) });
    expect(view.result.current).toBe('2');

    view.rerender({ areas: areasWith(['3']) });
    expect(view.result.current).toBe('2');
  });

  test('링크로 오지 않았으면 지역을 정하지 않은 사업장이 있어도 정하지 않는다', () => {
    const { result } = renderHook(() => useAreaTarget(businesses, areasWith(['2'])));
    expect(result.current).toBeNull();
  });
});
