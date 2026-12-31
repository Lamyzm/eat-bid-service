/**
 * @module 책임: 펼침판의 열린 칸을 주소 값(`open`)으로 읽고 바꾼다. 주소가 유일한 원천이라 서버가 그린 첫 그림부터 그 칸이 열려 있고, 새로고침과
 * 링크로 같은 칸이 다시 열린다. 쌓고 지우는 차례는 `tile-history`가 정한다.
 */
'use client';

import { parseAsString, useQueryState } from 'nuqs';
import { useState } from 'react';

import { useCloseOnBack } from '@/shared/lib/use-close-on-back';
import { historyBack, urlBehind } from '@/shared/lib/visit-history';

import { OPEN_TILE_SEARCH_KEY, openTileInAddress } from './open-tile-address';
import { createTileHistory, isClosedBehind } from './tile-history';

export function useOpenTile() {
  const [openId, setOpenId] = useQueryState(OPEN_TILE_SEARCH_KEY, parseAsString);
  // `setOpenId`는 열쇠와 parser가 그대로면 바뀌지 않는다(nuqs). 판이 사는 동안 규칙 하나가 누른 차례를 세운다.
  const [history] = useState(() =>
    createTileHistory<string>({
      write: (tileId, mode) => setOpenId(tileId, { history: mode }),
      back: historyBack,
      current: openTileInAddress,
      closedBehind: () => isClosedBehind(urlBehind(), window.location.href, OPEN_TILE_SEARCH_KEY)
    })
  );
  useCloseOnBack(OPEN_TILE_SEARCH_KEY, openId !== null, () => {
    void setOpenId(null, { history: 'replace' });
  });
  return { openId, open: history.open, close: history.close };
}
