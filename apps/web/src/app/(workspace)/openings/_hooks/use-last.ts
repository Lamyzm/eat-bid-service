/** @module 책임: 마지막으로 받은 값을 붙들어, 다시 받는 동안이나 받다 실패했을 때 값이 비지 않게 한다. 무엇을 받는지는 모른다. */
'use client';

import { useState } from 'react';

export function useLast<Value>(value: Value | undefined): Value | undefined {
  const [last, setLast] = useState<{ readonly value: Value } | null>(null);
  if (value === undefined) return last?.value;
  if (last === null || last.value !== value) setLast({ value });
  return value;
}
