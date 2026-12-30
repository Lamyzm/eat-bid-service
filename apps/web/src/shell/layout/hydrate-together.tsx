/** @module 책임: 화면을 다 받으면 아직 이어받지 못한 칸을 한꺼번에 이어받게 한다. 그리는 것은 없다. */
'use client';

import { createContext, startTransition, useEffect, useState, type ReactNode } from 'react';

import { openTileInAddress } from '@/shared/ui/expand-board/open-tile-address';

const HasLoaded = createContext(false);

/**
 * React는 스트리밍으로 받은 칸을 급하지 않은 일로 미뤄 하나씩 이어받는다. 느린 기기에서는 그동안 누른 판의 주소를 Next가 늦게 확정하고, 그사이 판 안의 다른 값을
 * 고르면 nuqs가 앞 값을 놓쳐 판이 닫혔다 다시 서며 뒤로 가기도 한 번 더 눌러야 한다(#1289). 감싼 화면 위의 context 값이 급하게 바뀌면 React가 남은
 * 칸을 먼저 이어받는 것을 쓴다. 이 값을 읽는 곳은 없다.
 *
 * 칸을 펼친 채 연 화면에서는 전환으로 바꾼다. 서버가 그려 보낸 펼친 칸은 이어받기 시작한 뒤에야 코드를 받는데(`lazyFull`), 급한 갱신은 그 코드를 기다리지
 * 않고 칸을 뼈대로 갈아 끼워 이미 읽고 있던 내용이 사라졌다 다시 선다. 전환은 아주 느린 기기에서 그만큼 앞당기지 못하므로 다른 화면까지 쓰지 않는다.
 */
export function HydrateTogether({ children }: { readonly children: ReactNode }) {
  const [hasLoaded, setHasLoaded] = useState(false);
  useEffect(() => {
    // 셸이 붙는 지금 읽는다. 나중에 읽으면 그사이 눌러서 연 칸도 섞인다.
    const isOpenedByServer = openTileInAddress() !== null;
    const takeOver = () => {
      if (isOpenedByServer) startTransition(() => setHasLoaded(true));
      else setHasLoaded(true);
    };
    if (document.readyState === 'complete') return takeOver();
    window.addEventListener('load', takeOver, { once: true });
    return () => window.removeEventListener('load', takeOver);
  }, []);
  return <HasLoaded value={hasLoaded}>{children}</HasLoaded>;
}
