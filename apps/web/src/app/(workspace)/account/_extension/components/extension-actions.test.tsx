import { afterEach, describe, expect, test } from 'bun:test';
import { cleanup, render } from '@testing-library/react';
import { renderToString } from 'react-dom/server';

import { ExtensionActions } from './extension-actions';

const STORE = 'https://chromewebstore.google.com/detail/eatbid/cioiadncpcloimkghdbabhjpdmlcignh';
const WINDOWS_CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const WINDOWS_EDGE = `${WINDOWS_CHROME} Edg/131.0.0.0`;
const WINDOWS_WHALE =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Whale/4.29.282.14 Safari/537.36';
const WINDOWS_FIREFOX =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0';
const ANDROID_CHROME =
  'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

const WINDOWS8_CHROME_109 =
  'Mozilla/5.0 (Windows NT 6.3; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/109.0.0.0 Safari/537.36';

const original = navigator.userAgent;

// 크롬 계열은 실제 브라우저처럼 user agent와 같은 판의 Client Hints를 함께 낸다. `withoutHints`는 Chromium 90 미만을 흉내 낸다.
function asBrowser(userAgent: string, { withoutHints = false } = {}) {
  Object.defineProperty(navigator, 'userAgent', { value: userAgent, configurable: true });
  const major = /Chrome\/(\d+)/.exec(userAgent)?.[1];
  const hints =
    major !== undefined && !withoutHints
      ? { brands: [{ brand: 'Chromium', version: major }] }
      : undefined;
  Object.defineProperty(navigator, 'userAgentData', { value: hints, configurable: true });
}

afterEach(() => {
  cleanup();
  asBrowser(original);
});

describe('준비 순서 크롬 확장 줄의 행동', () => {
  test('크롬과 엣지에서는 크롬에 추가가 새 탭으로 스토어 항목을 연다', () => {
    for (const agent of [WINDOWS_CHROME, WINDOWS_EDGE]) {
      asBrowser(agent);
      const screen = render(<ExtensionActions storeUrl={STORE} primary={false} />);
      const link = screen.getByRole('link', { name: '크롬에 추가 (새 탭)' });
      expect(link.getAttribute('href')).toBe(STORE);
      expect(link.getAttribute('target')).toBe('_blank');
      expect(link.getAttribute('rel')).toContain('noopener');
      cleanup();
    }
  });

  test('웨일과 파이어폭스에서는 단추 대신 크롬에서 열어 주세요와 크롬 받기를 보인다', () => {
    for (const agent of [WINDOWS_WHALE, WINDOWS_FIREFOX]) {
      asBrowser(agent);
      const screen = render(<ExtensionActions storeUrl={STORE} primary={false} />);
      expect(screen.queryByRole('link', { name: /크롬에 추가/ })).toBeNull();
      expect(screen.getByText('크롬에서 열어 주세요')).toBeTruthy();
      expect(screen.getByRole('link', { name: '크롬 받기 (새 탭)' })).toBeTruthy();
      cleanup();
    }
  });

  test('휴대폰에서는 PC에서 열어 주세요만 보인다', () => {
    asBrowser(ANDROID_CHROME);
    const screen = render(<ExtensionActions storeUrl={STORE} primary={false} />);
    expect(screen.getByText('PC에서 열어 주세요')).toBeTruthy();
    expect(screen.queryAllByRole('link')).toHaveLength(0);
  });

  test('서버 렌더에서는 브라우저를 모르므로 단추 대신 뼈대만 그린다', () => {
    const html = renderToString(<ExtensionActions storeUrl={STORE} primary={false} />);
    expect(html).not.toContain('<a');
    expect(html).not.toContain('열어 주세요');
  });

  test('사이드 패널을 못 돌리는 크롬 109에서는 크롬에 추가 대신 업데이트 안내를 보인다', () => {
    asBrowser(WINDOWS8_CHROME_109);
    const screen = render(<ExtensionActions storeUrl={STORE} primary={false} />);
    expect(screen.queryByRole('link', { name: /크롬에 추가/ })).toBeNull();
    expect(screen.getByText('이 컴퓨터의 Chrome에서는 eaT 옆 패널을 쓸 수 없어요')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Chrome 업데이트하기 (새 탭)' })).toBeTruthy();
  });

  test('판 정보를 내지 않는 오래된 크롬도 업데이트 안내를 보인다', () => {
    asBrowser(WINDOWS_CHROME, { withoutHints: true });
    const screen = render(<ExtensionActions storeUrl={STORE} primary={false} />);
    expect(screen.queryByRole('link', { name: /크롬에 추가/ })).toBeNull();
    expect(screen.getByText('이 컴퓨터의 Chrome에서는 eaT 옆 패널을 쓸 수 없어요')).toBeTruthy();
  });

  test('스토어 주소가 비면 줄을 그리지 않는다', () => {
    asBrowser(WINDOWS_CHROME);
    const screen = render(<ExtensionActions storeUrl={null} primary={false} />);
    expect(screen.container.textContent).toBe('');
    expect(screen.queryByRole('link')).toBeNull();
  });
});
