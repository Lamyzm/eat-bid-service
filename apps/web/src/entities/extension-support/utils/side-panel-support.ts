/**
 * @module 책임: 지금 Chrome이 eatbid 확장의 사이드 패널(`chrome.sidePanel`, Chrome 114+)을 돌릴 수 있는지를 User-Agent Client Hints의
 * Chromium 판으로 가른다. 확장 manifest의 `minimum_chrome_version`과 같은 하한을 쓴다(ADR 0126, #1115).
 */

/** 확장 manifest의 `minimum_chrome_version`과 같아야 한다. 웹에서는 `chrome.sidePanel`을 볼 수 없어 판 번호로 가른다. */
export const SIDE_PANEL_MIN_CHROMIUM = 114;

export type SidePanelSupport = 'supported' | 'too-old';

export interface ClientHintBrand {
  readonly brand: string;
  readonly version: string;
}

/**
 * 크롬·엣지에서 부른다고 가정한다(다른 브라우저 갈래는 화면이 먼저 거른다). `navigator.userAgentData`는 Chromium 90부터 있으므로,
 * 크롬 계열인데 없으면 90보다 오래된 것으로 본다. user agent 문자열은 읽지 않는다.
 */
export function sidePanelSupport(brands: readonly ClientHintBrand[] | undefined): SidePanelSupport {
  if (brands === undefined) return 'too-old';
  const chromium = brands.find((entry) => entry.brand === 'Chromium');
  if (chromium === undefined) return 'supported';
  const major = Number.parseInt(chromium.version, 10);
  return Number.isNaN(major) || major >= SIDE_PANEL_MIN_CHROMIUM ? 'supported' : 'too-old';
}
