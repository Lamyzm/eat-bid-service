import { afterEach, describe, expect, test } from 'bun:test';
import { cleanup, renderHook } from '@testing-library/react';

import { useLast } from './use-last';

describe('마지막으로 받은 값 붙들기', () => {
  afterEach(cleanup);

  test('값이 비면 마지막 값을 그대로 주고, 새 값이 오면 새 값을 준다', () => {
    const { result, rerender } = renderHook(
      ({ value }: { value: readonly string[] | undefined }) => useLast(value),
      { initialProps: { value: undefined as readonly string[] | undefined } }
    );
    expect(result.current).toBeUndefined();

    const first = ['11-23'];
    rerender({ value: first });
    rerender({ value: undefined });
    expect(result.current).toBe(first);

    const second = ['11-23', '11-24'];
    rerender({ value: second });
    expect(result.current).toBe(second);
  });
});
