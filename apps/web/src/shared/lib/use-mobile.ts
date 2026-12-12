/** @module 책임: 공식 Sidebar가 좁은 화면에서 Sheet로 갈아 끼울지 고르는 md 경계 판정을 matchMedia 구독 하나로 제공한다. */
'use client';
import { useSyncExternalStore } from 'react';

import { belowQuery } from './breakpoints';

const query = belowQuery('md');
const subscribe = (notify: () => void) => {
  const media = window.matchMedia(query);
  media.addEventListener('change', notify);
  return () => media.removeEventListener('change', notify);
};
const snapshot = () => window.matchMedia(query).matches;
// 서버는 폭을 모르므로 넓은 배치로 그리고, 첫 hydrate 뒤 구독이 실제 폭으로 바로잡는다.
const serverSnapshot = () => false;

/** 공식 shadcn Sidebar가 부르는 이름을 그대로 둔다. 화면은 보이고 숨기기를 이 hook이 아니라 `hidden md:block`으로 한다. */
export function useIsMobile() {
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}
