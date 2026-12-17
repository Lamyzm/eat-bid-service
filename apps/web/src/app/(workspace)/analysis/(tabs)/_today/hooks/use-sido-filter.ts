/**
 * @module 책임: 오늘 수집의 시도 거름(고른 시도 하나, 다시 누르면 풂)을 소유한다. 탭 수명 동안만 둔다 — 주소에 남기지 않는 까닭은 오늘
 * 수집이 날마다 비는 화면이라 어제 고른 시도로 열 일이 없어서다.
 */
'use client';

import { useCallback, useState } from 'react';

export interface SidoFilter {
  readonly sido: string | null;
  readonly toggle: (id: string) => void;
  readonly clear: () => void;
}

export function useSidoFilter(): SidoFilter {
  const [sido, setSido] = useState<string | null>(null);
  const toggle = useCallback((id: string) => setSido((current) => (current === id ? null : id)), []);
  const clear = useCallback(() => setSido(null), []);
  return { sido, toggle, clear };
}
