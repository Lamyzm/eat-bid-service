/**
 * @module 책임: 서버가 보낸 화면을 이어받는 첫 그림인지 알려 준다. 브라우저만 부르는 조회는 이 그림에서 서버와 같이 `기다리는 중`으로 답해야 한다. React는 큰 칸을
 * 따로 떼어 늦게 이어받으므로, 먼저 이어받은 칸이 부른 답이 그 전에 와 있으면 서버가 그린 뼈대와 어긋나 칸을 통째로 다시 그린다. 눌러서 연 칸은 이어받는 것이
 * 아니라 처음부터 false다.
 */
'use client';

import { useSyncExternalStore } from 'react';

const neverChanges = () => () => undefined;

export function useIsHydrating(): boolean {
  return useSyncExternalStore(
    neverChanges,
    () => false,
    () => true
  );
}
