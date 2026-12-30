/** @module 책임: 할 일 화면의 `넣을 지역` 링크(`#business-areas`)로 이 고객 화면에 왔는지 주소에서 읽는다. */
'use client';

import { useSyncExternalStore } from 'react';

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

export function useAreaAnchor(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.location.hash === '#business-areas',
    () => false
  );
}
