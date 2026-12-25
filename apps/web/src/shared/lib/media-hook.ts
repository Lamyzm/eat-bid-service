/** @module 책임: 화면 폭 같은 CSS 조건 하나를 듣는 hook을 만든다. 어느 조건이고 무엇을 바꾸는지는 부르는 파일이 정한다. */
'use client';
import { useSyncExternalStore } from 'react';

/** @param onServer 서버는 창을 모른다. 서버가 그린 화면과 첫 hydrate가 쓸 답이고, 그 뒤 실제 창으로 바로잡는다. */
export function mediaHook(query: string, onServer: boolean): () => boolean {
  const subscribe = (notify: () => void) => {
    const media = window.matchMedia(query);
    media.addEventListener('change', notify);
    return () => media.removeEventListener('change', notify);
  };
  const snapshot = () => window.matchMedia(query).matches;
  const serverSnapshot = () => onServer;
  return function useMedia() {
    return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  };
}
