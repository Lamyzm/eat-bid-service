/**
 * @module 책임: 펼침판의 열린 칸을 주소 값(`open`)으로 읽고 바꾼다. 주소가 유일한 원천이라 서버가 그린 첫 그림부터 그 칸이 열려 있고, 새로고침과
 * 링크로 같은 칸이 다시 열린다. 쌓고 지우는 차례는 `tile-history`가 정한다.
 */
'use client';

import type { ElapsedMilliseconds } from '@eatbid/domain';
import { parseAsString, useQueryState } from 'nuqs';
import { useEffect, useState } from 'react';

import { historyBackWait } from '@/shared/lib/time-policy';

import { createTileHistory } from './tile-history';

/** 칸 id를 싣는 주소 값의 이름이다. 한 화면에 판은 하나다. */
export const OPEN_TILE_SEARCH_KEY = 'open';

const POP_STATE_WAIT: ElapsedMilliseconds = historyBackWait.popState;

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
  // `setOpenId`는 열쇠와 parser가 그대로면 바뀌지 않는다(nuqs). 판이 사는 동안 규칙 하나가 쌓은 칸을 기억한다.
  const [history] = useState(() =>
    createTileHistory({
      write: (tileId, mode) => setOpenId(tileId, { history: mode }),
      back: historyBack,
      current: () => new URLSearchParams(window.location.search).get(OPEN_TILE_SEARCH_KEY)
    })
  );
  // 뒤로 가기로 닫혔거나 화면을 떠났으면(숨은 사본으로 남는 것 포함) 쌓은 칸 기억을 버린다.
  useEffect(() => {
    if (openId === null) history.forget();
  }, [openId, history]);
  useEffect(() => () => history.forget(), [history]);
  return { openId, open: history.open, close: history.close };
}
