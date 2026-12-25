/**
 * @module 책임: 펼침판의 열린 칸을 주소 값(`open`)으로 읽고 바꾼다. 주소가 유일한 원천이라 서버가 그린 첫 그림부터 그 칸이 열려 있고, 새로고침과
 * 링크로 같은 칸이 다시 열린다. 쌓고 지우는 차례는 `tile-history`가 정한다.
 */
'use client';

import type { ElapsedMilliseconds } from '@eatbid/domain';
import { parseAsString, useQueryState } from 'nuqs';
import { useState } from 'react';

import { historyBackWait } from '@/shared/lib/time-policy';
import { useCloseOnBack } from '@/shared/lib/use-close-on-back';

import { createTileHistory, isClosedBehind } from './tile-history';

/** 칸 id를 싣는 주소 값의 이름이다. 한 화면에 판은 하나다. */
const OPEN_TILE_SEARCH_KEY = 'open';

const POP_STATE_WAIT: ElapsedMilliseconds = historyBackWait.popState;

/** TypeScript 5.9의 DOM 타입에 Navigation API가 아직 없어 쓰는 만큼만 적는다. */
interface NavigationWindow {
  readonly navigation?: {
    readonly currentEntry: { readonly index: number } | null;
    readonly entries: () => readonly { readonly url: string | null }[];
  };
}

/** 바로 앞 방문 기록의 주소다. 다른 사이트이거나 이 기능이 없는 브라우저면 없다 — 그때 닫기는 주소만 비운다. */
function urlBehind(): string | null | undefined {
  const { navigation } = window as NavigationWindow;
  const index = navigation?.currentEntry?.index ?? 0;
  return navigation?.entries()[index - 1]?.url;
}

/** 뒤로 가기가 끝나기를 기다린다. 사건이 오지 않아도 한도가 지나면 넘어간다 — 닫기가 멈춰 서지 않게. */
function historyBack(): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      window.clearTimeout(timer);
      window.removeEventListener('popstate', done);
      resolve();
    };
    const timer = window.setTimeout(done, POP_STATE_WAIT);
    window.addEventListener('popstate', done);
    window.history.back();
  });
}

export function useOpenTile() {
  const [openId, setOpenId] = useQueryState(OPEN_TILE_SEARCH_KEY, parseAsString);
  // `setOpenId`는 열쇠와 parser가 그대로면 바뀌지 않는다(nuqs). 판이 사는 동안 규칙 하나가 누른 차례를 세운다.
  const [history] = useState(() =>
    createTileHistory({
      write: (tileId, mode) => setOpenId(tileId, { history: mode }),
      back: historyBack,
      current: () => new URLSearchParams(window.location.search).get(OPEN_TILE_SEARCH_KEY),
      closedBehind: () => isClosedBehind(urlBehind(), window.location.href, OPEN_TILE_SEARCH_KEY)
    })
  );
  useCloseOnBack(OPEN_TILE_SEARCH_KEY, openId !== null, () => {
    void setOpenId(null, { history: 'replace' });
  });
  return { openId, open: history.open, close: history.close };
}
