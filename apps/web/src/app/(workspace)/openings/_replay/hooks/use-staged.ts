/** @module 책임: 닫는 동안에도 마지막으로 보던 공고를 무대에 남긴다. 무대가 줄로 다 돌아가면 내린다. */
'use client';

import { useCallback, useState } from 'react';

import type { ReplayTarget } from './use-replay-target';

export function useStaged(target: ReplayTarget | null): {
  readonly staged: ReplayTarget | null;
  /** 무대가 다 닫혔다. */
  readonly clear: () => void;
} {
  const [staged, setStaged] = useState(target);
  if (target !== null && target !== staged) setStaged(target);
  const clear = useCallback(() => setStaged(null), []);
  return { staged: target ?? staged, clear };
}
