/** @module 책임: 고른 공고의 카드에 두 기록을 함께 세울 만큼 창이 높은지 읽는다. 서버와 첫 그림은 낮은 창으로 본다. 같은 높이를 notices.css의 탭 줄 숨김도 쓴다. */
'use client';

import { useSyncExternalStore } from 'react';

const TALL_WINDOW = '(min-width: 1024px) and (min-height: 900px)';

function subscribe(notify: () => void): () => void {
  const query = window.matchMedia(TALL_WINDOW);
  query.addEventListener('change', notify);
  return () => query.removeEventListener('change', notify);
}

export function useTallWindow(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(TALL_WINDOW).matches,
    () => false
  );
}
