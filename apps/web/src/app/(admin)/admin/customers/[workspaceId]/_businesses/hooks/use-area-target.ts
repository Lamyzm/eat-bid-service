/**
 * @module 책임: 할 일 화면의 `넣을 지역` 링크(`#business-areas`)로 왔을 때 열어 둘 사업장을 한 번 정해 지킨다. 지역을 저장하면 그 사업장은 더는
 * `정하지 않음`이 아니라서, 그때마다 다시 고르면 방금 고친 사업장이 닫히고 다른 사업장이 열린다.
 */
'use client';

import { useState, useSyncExternalStore } from 'react';

import type { OperatorCustomerBusiness } from '@/api/operator';

import { areaTargetOf, type Areas } from '../utils/present-tiles';

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

function useAreaAnchor(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.location.hash === '#business-areas',
    () => false
  );
}

/** 지역을 처음 읽었을 때 정하지 않은 첫 사업장의 id다. 링크로 오지 않았거나 모두 정했으면 null이다. */
export function useAreaTarget(
  businesses: readonly OperatorCustomerBusiness[],
  areas: Areas
): string | null {
  const anchored = useAreaAnchor();
  const [target, setTarget] = useState<string | null>();
  if (anchored && areas !== null && target === undefined) {
    setTarget(areaTargetOf(businesses, areas));
  }
  return target ?? null;
}
