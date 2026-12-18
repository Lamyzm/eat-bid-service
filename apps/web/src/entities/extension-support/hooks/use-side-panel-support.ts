/**
 * @module 책임: 브라우저의 User-Agent Client Hints를 읽어 사이드 패널을 쓸 수 있는지와 할 일을 돌려준다. 크롬이 114보다 낮은 Windows일 때만 OS 판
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
// 시험이 브라우저를 바꿔 끼운 뒤 앞 시험의 늦은 응답이 새 값을 덮지 않게 세대를 센다.
let generation = 0;
const listeners = new Set<() => void>();

const notify = () => {
  for (const listener of listeners) listener();
};

function requestPlatformVersion() {
  if (platformVersion !== undefined) return;
  const data = userAgentData();
  if (data?.getHighEntropyValues === undefined) {
    platformVersion = 'failed';
    notify();
    return;
  }
  platformVersion = 'pending';
  const asked = generation;
  data
    .getHighEntropyValues(['platformVersion'])
    .then((values) => values.platformVersion ?? 'failed')
    .catch(() => 'failed' as const)
    .then((answer) => {
      if (asked !== generation) return;
      platformVersion = answer;
      notify();
    });
}

const lowEntropyAdvice = () => {
  const data = userAgentData();
  return { brands: data?.brands, platform: data?.platform };
};

/**
 * Windows에서 OS 판을 기다리는 동안은 `unknown`을 돌려준다. 그 사이에 두 할 일을 그렸다가 Windows 7·8 판정이 오면 줄이 사라져 아래가
 * 당겨지므로, 화면은 그동안 뼈대를 둔다.
 */
const snapshot = (): SidePanelAdvice | 'unknown' => {
  const low = lowEntropyAdvice();
  const quick = sidePanelAdvice(low);
  if (quick === 'supported' || low.platform !== 'Windows') return quick;
  if (platformVersion === undefined || platformVersion === 'pending') return 'unknown';
  return sidePanelAdvice({
    ...low,
    platformVersion: platformVersion === 'failed' ? undefined : platformVersion
  });
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  if (snapshot() === 'unknown') requestPlatformVersion();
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
  generation += 1;
}
