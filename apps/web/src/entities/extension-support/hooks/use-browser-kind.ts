/**
 * @module 책임: 브라우저의 user agent를 읽어 크롬 확장 줄·확장 안내의 갈래를 돌려준다. 서버 렌더에는 user agent 힌트가 없으므로 `unknown`을
 * 돌려주고, 브라우저에서 수화한 뒤 실제 갈래로 바뀐다 — 서버와 브라우저가 다른 단추를 그려 수화가 어긋나지 않게 한다.
 */
'use client';
import { useSyncExternalStore } from 'react';

import { classifyBrowser, isEdge, type BrowserKind } from '../utils/browser-kind';

interface UserAgentData {
  readonly mobile?: boolean;
}

// user agent는 화면이 떠 있는 동안 바뀌지 않으므로 구독할 일이 없다.
const subscribe = () => () => undefined;

const snapshot = (): BrowserKind => {
  const hints = (navigator as Navigator & { readonly userAgentData?: UserAgentData }).userAgentData;
  return classifyBrowser({
    userAgent: navigator.userAgent,
    mobile: hints?.mobile,
    maxTouchPoints: navigator.maxTouchPoints
  });
};

const serverSnapshot = (): 'unknown' => 'unknown';

export function useBrowserKind(): BrowserKind | 'unknown' {
  return useSyncExternalStore<BrowserKind | 'unknown'>(subscribe, snapshot, serverSnapshot);
}

const edgeSnapshot = () => isEdge(navigator.userAgent);
const edgeServerSnapshot = () => false;

/** 엣지인지다. 서버 그림과 수화 직후에는 크롬으로 그린다. */
export function useIsEdge(): boolean {
  return useSyncExternalStore(subscribe, edgeSnapshot, edgeServerSnapshot);
}
