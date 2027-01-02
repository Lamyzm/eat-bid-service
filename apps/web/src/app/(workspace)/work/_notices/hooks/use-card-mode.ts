/** @module 책임: 창의 크기에 맞는 고른 공고 카드의 아래 자리 배치를 준다. 바뀌는 크기는 사업장 수마다 다르고, 탭과 나란히 선 칸은 부품이 달라 CSS로 숨겨 고를 수 없다. */
'use client';

import { useCallback, useSyncExternalStore } from 'react';

import { cardMode, cardQueries, type CardMode } from '../utils/card-mode';

const matches = (query: string) => window.matchMedia(query).matches;

/** 서버는 창의 크기를 모른다. 카드는 브라우저가 값을 읽은 뒤에 서므로 첫 배치가 보였다가 바뀌지 않는다. */
export function useCardMode(firms: number): CardMode {
  const subscribe = useCallback(
    (notify: () => void) => {
      const media = Object.values(cardQueries(firms)).map((query) => window.matchMedia(query));
      for (const each of media) each.addEventListener('change', notify);
      return () => {
        for (const each of media) each.removeEventListener('change', notify);
      };
    },
    [firms]
  );
  return useSyncExternalStore(
    subscribe,
    () => cardMode(matches, firms),
    () => 'tabs'
  );
}
