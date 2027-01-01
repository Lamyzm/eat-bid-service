import { afterEach, describe, expect, test } from 'bun:test';
import { cleanup, render } from '@testing-library/react';
import { renderToString } from 'react-dom/server';

import { resetSidePanelHintsForTest } from '@/entities/extension-support/hooks/use-side-panel-support';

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

// 크롬 계열은 실제 브라우저처럼 user agent와 같은 판의 Client Hints를 함께 낸다. `withoutHints`는 Chromium 90 미만을 흉내 내고,
// `platformVersion`은 높은 엔트로피 힌트(Windows 7·8은 0.x, 10 이상은 1.0.0 이상)다.
function asBrowser(
  userAgent: string,
  {
    withoutHints = false,
    platform = 'Windows',
    platformVersion
  }: { withoutHints?: boolean; platform?: string; platformVersion?: string } = {}
) {
  Object.defineProperty(navigator, 'userAgent', { value: userAgent, configurable: true });
  const major = /Chrome\/(\d+)/.exec(userAgent)?.[1];
  const hints =
    major !== undefined && !withoutHints
      ? {
          brands: [{ brand: 'Chromium', version: major }],
          platform,
          getHighEntropyValues: () => Promise.resolve({ platformVersion })
        }
      : undefined;
  Object.defineProperty(navigator, 'userAgentData', { value: hints, configurable: true });
  resetSidePanelHintsForTest();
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

  test('설치 화면의 휴대폰에서는 PC의 크롬에서 열라는 안내와 크롬 받기를 보인다', () => {
    asBrowser(ANDROID_CHROME);
    const screen = render(<ExtensionActions storeUrl={STORE} primary chromeLinkOnPhone />);
    expect(screen.getByText('PC의 크롬에서 열어 주세요')).toBeTruthy();
    expect(screen.getByRole('link', { name: '크롬 받기 (새 탭)' })).toBeTruthy();
  });

  test('서버 렌더에서는 브라우저를 모르므로 단추 대신 뼈대만 그린다', () => {
    const html = renderToString(<ExtensionActions storeUrl={STORE} primary={false} />);
    expect(html).not.toContain('<a');
    expect(html).not.toContain('열어 주세요');
  });

  test('Windows 8의 크롬 109에서는 업데이트 대신 Windows 10 이상 컴퓨터를 할 일로 보이고 크롬 받기를 두지 않는다', async () => {
    asBrowser(WINDOWS8_CHROME_109, { platformVersion: '0.3.0' });
    const screen = render(<ExtensionActions storeUrl={STORE} primary={false} />);
    // OS 판을 받기 전에는 두 할 일을 먼저 그렸다가 지우지 않고 뼈대만 둔다.
    expect(screen.queryByText(/업데이트/)).toBeNull();
    expect(
      await screen.findByText('Windows 10 이상 컴퓨터에서 확장을 추가해 주세요.')
    ).toBeTruthy();
    expect(
      screen.getByText('Windows 7·8 컴퓨터에서는 크롬을 더 이상 업데이트할 수 없어요.')
    ).toBeTruthy();
    expect(screen.getByText('지금 쓰시는 크롬에서는 eatbid 확장을 쓸 수 없어요')).toBeTruthy();
    expect(screen.queryByText('크롬을 최신 버전으로 업데이트해 주세요.')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
  });

  test('Windows 10의 크롬 113에서는 크롬 업데이트만 할 일로 보이고 크롬 받기를 둔다', async () => {
    asBrowser(WINDOWS_CHROME.replace('Chrome/131', 'Chrome/113'), { platformVersion: '10.0.0' });
    const screen = render(<ExtensionActions storeUrl={STORE} primary={false} />);
    expect(await screen.findByText('크롬을 최신 버전으로 업데이트해 주세요.')).toBeTruthy();
    expect(screen.queryByText(/Windows 10 이상/)).toBeNull();
    expect(screen.queryByRole('link', { name: /크롬에 추가/ })).toBeNull();
    expect(screen.getByRole('link', { name: '크롬 받기 (새 탭)' })).toBeTruthy();
  });

  test('맥의 크롬 113은 OS 판을 묻지 않고 크롬 업데이트만 할 일로 보인다', () => {
    asBrowser(WINDOWS_CHROME.replace('Chrome/131', 'Chrome/113'), { platform: 'macOS' });
    const screen = render(<ExtensionActions storeUrl={STORE} primary={false} />);
    expect(screen.getByText('크롬을 최신 버전으로 업데이트해 주세요.')).toBeTruthy();
    expect(screen.queryByText(/Windows 10 이상/)).toBeNull();
  });

  test('OS 판을 알 수 없는 오래된 크롬에서는 두 할 일을 함께 보인다', () => {
    asBrowser(WINDOWS_CHROME, { withoutHints: true });
    const screen = render(<ExtensionActions storeUrl={STORE} primary={false} />);
    expect(screen.queryByRole('link', { name: /크롬에 추가/ })).toBeNull();
    expect(screen.getByText('크롬을 최신 버전으로 업데이트해 주세요.')).toBeTruthy();
    expect(
      screen.getByText('업데이트가 안 되면 Windows 10 이상 컴퓨터에서 확장을 추가해 주세요.')
    ).toBeTruthy();
  });

  test('스토어 주소가 비면 줄을 그리지 않는다', () => {
    asBrowser(WINDOWS_CHROME);
    const screen = render(<ExtensionActions storeUrl={null} primary={false} />);
    expect(screen.container.textContent).toBe('');
    expect(screen.queryByRole('link')).toBeNull();
  });
});
