/**
 * @module 책임: 브라우저의 User-Agent Client Hints를 읽어 사이드 패널을 쓸 수 있는지와 할 일을 돌려준다. 크롬이 114보다 낮을 때만 OS 판
 * (`platformVersion`, 높은 엔트로피 힌트)을 한 번 물어 받은 뒤 다시 그린다. 서버 렌더에는 힌트가 없으므로 `unknown`을 돌려준다 — 서버와
 * 브라우저가 다른 줄을 그려 수화가 어긋나지 않게 한다.
 */
'use client';
import { useSyncExternalStore } from 'react';

import {
  sidePanelAdvice,
  type ClientHintBrand,
  type SidePanelAdvice
} from '../utils/side-panel-support';

interface UserAgentData {
  readonly brands?: readonly ClientHintBrand[];
  readonly platform?: string;
  getHighEntropyValues?(hints: readonly string[]): Promise<{ readonly platformVersion?: string }>;
}

const userAgentData = (): UserAgentData | undefined =>
  (navigator as Navigator & { readonly userAgentData?: UserAgentData }).userAgentData;

// OS 판은 화면이 떠 있는 동안 바뀌지 않으므로 한 번 받아 둔다. `failed`면 거절됐거나 힌트가 없어 판을 모르는 채로 둔다.
let platformVersion: string | 'pending' | 'failed' | undefined;
const listeners = new Set<() => void>();

function requestPlatformVersion() {
  const data = userAgentData();
  if (platformVersion !== undefined || data?.getHighEntropyValues === undefined) return;
  platformVersion = 'pending';
  data
    .getHighEntropyValues(['platformVersion'])
    .then((values) => {
      platformVersion = values.platformVersion ?? 'failed';
    })
    .catch(() => {
      platformVersion = 'failed';
    })
    .finally(() => {
      for (const listener of listeners) listener();
    });
}

const lowEntropyAdvice = () => {
  const data = userAgentData();
  return { brands: data?.brands, platform: data?.platform };
};

const snapshot = (): SidePanelAdvice => {
  const known =
    typeof platformVersion === 'string' &&
    platformVersion !== 'pending' &&
    platformVersion !== 'failed';
  return sidePanelAdvice({
    ...lowEntropyAdvice(),
    platformVersion: known ? platformVersion : undefined
  });
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  if (sidePanelAdvice(lowEntropyAdvice()) !== 'supported') requestPlatformVersion();
  return () => {
    listeners.delete(listener);
  };
};

const serverSnapshot = (): 'unknown' => 'unknown';

export function useSidePanelSupport(): SidePanelAdvice | 'unknown' {
  return useSyncExternalStore<SidePanelAdvice | 'unknown'>(subscribe, snapshot, serverSnapshot);
}

/** 시험이 브라우저를 바꿔 끼울 때 받아 둔 OS 판을 지운다. */
export function resetSidePanelHintsForTest() {
  platformVersion = undefined;
}
