/**
 * @module 책임: 펼침판의 열린 칸을 주소 값(`open`)으로 읽고 바꾼다. 주소가 유일한 원천이라 서버가 그린 첫 그림부터 그 칸이 열려 있고, 새로고침과
 * 링크로 같은 칸이 다시 열린다. 쌓고 지우는 차례는 `tile-history`가 정한다. 열린 칸 안에서만 뜻이 있는 주소 값은 칸을 바꾸거나 닫을 때 함께 지운다.
 */
'use client';

import { parseAsString, useQueryStates } from 'nuqs';
import { useState } from 'react';

import { useCloseOnBack } from '@/shared/lib/use-close-on-back';
import { historyBack, urlsBehind } from '@/shared/lib/visit-history';

import { OPEN_TILE_SEARCH_KEY, openTileInAddress } from './open-tile-address';
import { createTileHistory, stepsToClosed } from './tile-history';

/** 열린 칸 안에서만 뜻이 있는 주소 값이다(사업장별 표에서 고른 사업장). */
export type InnerValues = Readonly<Record<string, string>>;

const NO_KEYS: readonly string[] = [];

interface OpenedTile {
  readonly tileId: string;
  readonly inner: InnerValues;
}

/** @param innerKeys 열린 칸 안에서만 뜻이 있는 주소 값의 이름이다. 판이 사는 동안 바뀌지 않는다. */
export function useOpenTile(innerKeys: readonly string[] = NO_KEYS) {
  const [{ keys, parsers }] = useState(() => {
    const keys = [OPEN_TILE_SEARCH_KEY, ...innerKeys];
    return { keys, parsers: Object.fromEntries(keys.map((key) => [key, parseAsString])) };
  });
  const [values, setValues] = useQueryStates(parsers);
  const openId = values[OPEN_TILE_SEARCH_KEY] ?? null;
  // `setValues`는 열쇠와 parser가 그대로면 바뀌지 않는다(nuqs). 판이 사는 동안 규칙 하나가 누른 차례를 세운다.
  const [history] = useState(() => {
    const closed = Object.fromEntries(keys.map((key) => [key, null]));
    const steps = () => stepsToClosed(urlsBehind(), window.location.href, keys);
    const { open, close } = createTileHistory<OpenedTile>({
      write: (opened, mode) =>
        setValues(
          opened === null
            ? closed
            : { ...closed, ...opened.inner, [OPEN_TILE_SEARCH_KEY]: opened.tileId },
          { history: mode }
        ),
      back: () => historyBack(steps()),
      current: openTileInAddress,
      closedBehind: () => steps() > 0
    });
    return { close, open: (tileId: string, inner: InnerValues = {}) => open({ tileId, inner }) };
  });
  useCloseOnBack(OPEN_TILE_SEARCH_KEY, openId !== null, () => {
    void setValues(Object.fromEntries(keys.map((key) => [key, null])), { history: 'replace' });
  });
  return { openId, open: history.open, close: history.close };
}
