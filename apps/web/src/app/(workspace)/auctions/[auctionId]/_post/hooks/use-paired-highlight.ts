/**
 * @module 책임: 값 자리 그림의 내 표지와 옆 `내 결과` 목록 줄 가운데 지금 짚은 사업장 하나를 쥔다. 한쪽을 가리키거나 초점을 주면 다른 쪽 짝이 함께
 * 강조된다 — 그림 이름표가 번호로 물러났을 때 번호와 목록 줄을 잇는 길이다(§6.6).
 */
'use client';

import { useState } from 'react';

export function usePairedHighlight() {
  const [businessId, setBusinessId] = useState<string | null>(null);
  return {
    businessId,
    enter: (id: string) => setBusinessId(id),
    leave: () => setBusinessId(null)
  };
}

export type PairedHighlight = ReturnType<typeof usePairedHighlight>;
