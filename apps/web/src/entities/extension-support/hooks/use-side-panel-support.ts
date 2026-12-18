/**
 * @module 책임: 브라우저의 User-Agent Client Hints를 읽어 사이드 패널을 쓸 수 있는지 돌려준다. 서버 렌더에는 힌트가 없으므로 `unknown`을
 * 돌려주고 수화한 뒤 실제 값으로 바뀐다 — 서버와 브라우저가 다른 줄을 그려 수화가 어긋나지 않게 한다.
 */
'use client';
import { useSyncExternalStore } from 'react';

import {
  sidePanelSupport,
  type ClientHintBrand,
  type SidePanelSupport
} from '../utils/side-panel-support';

interface UserAgentData {
  readonly brands?: readonly ClientHintBrand[];
}

// 브라우저 판은 화면이 떠 있는 동안 바뀌지 않으므로 구독할 일이 없다.
const subscribe = () => () => undefined;

const snapshot = (): SidePanelSupport =>
  sidePanelSupport(
    (navigator as Navigator & { readonly userAgentData?: UserAgentData }).userAgentData?.brands
  );

const serverSnapshot = (): 'unknown' => 'unknown';

export function useSidePanelSupport(): SidePanelSupport | 'unknown' {
  return useSyncExternalStore<SidePanelSupport | 'unknown'>(subscribe, snapshot, serverSnapshot);
}
