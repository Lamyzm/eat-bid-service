import { describe, expect, test } from 'bun:test';

import { classifyBrowser, isEdge } from './browser-kind';

const WINDOWS_CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const WINDOWS_EDGE = `${WINDOWS_CHROME} Edg/131.0.0.0`;
const WINDOWS_WHALE =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Whale/4.29.282.14 Safari/537.36';
const WINDOWS_FIREFOX =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0';
const MAC_SAFARI =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
const ANDROID_CHROME =
  'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';

describe('브라우저 갈래 판정', () => {
  test('PC 크롬과 엣지는 크롬 계열로 본다', () => {
    expect(classifyBrowser({ userAgent: WINDOWS_CHROME })).toBe('chromium');
    expect(classifyBrowser({ userAgent: WINDOWS_EDGE })).toBe('chromium');
  });

  test('엣지만 엣지로 본다', () => {
    expect(isEdge(WINDOWS_EDGE)).toBe(true);
    expect(isEdge(WINDOWS_CHROME)).toBe(false);
    expect(isEdge(WINDOWS_WHALE)).toBe(false);
  });

  test('웨일·파이어폭스·사파리 PC는 다른 PC 브라우저로 본다', () => {
    expect(classifyBrowser({ userAgent: WINDOWS_WHALE })).toBe('other-desktop');
    expect(classifyBrowser({ userAgent: WINDOWS_FIREFOX })).toBe('other-desktop');
    expect(classifyBrowser({ userAgent: MAC_SAFARI })).toBe('other-desktop');
  });

  test('휴대폰은 크롬이어도 PC가 아닌 것으로 본다', () => {
    expect(classifyBrowser({ userAgent: ANDROID_CHROME })).toBe('not-pc');
    expect(classifyBrowser({ userAgent: IPHONE_SAFARI })).toBe('not-pc');
  });

  test('맥 user agent를 내는 아이패드는 터치 지점으로 PC가 아닌 것으로 본다', () => {
    expect(classifyBrowser({ userAgent: MAC_SAFARI, maxTouchPoints: 5 })).toBe('not-pc');
  });

  test('PC용 사이트를 요청한 안드로이드 태블릿은 터치 지점으로 PC가 아닌 것으로 본다', () => {
    const linuxChrome =
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
    expect(classifyBrowser({ userAgent: linuxChrome, maxTouchPoints: 10 })).toBe('not-pc');
    expect(classifyBrowser({ userAgent: linuxChrome, maxTouchPoints: 0 })).toBe('chromium');
  });

  test('크롬 OS는 터치 화면이어도 PC로 본다', () => {
    const chromeOs =
      'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
    expect(classifyBrowser({ userAgent: chromeOs, maxTouchPoints: 10 })).toBe('chromium');
  });

  test('Client Hints가 휴대폰이라고 하면 PC가 아닌 것으로 본다', () => {
    expect(classifyBrowser({ userAgent: WINDOWS_CHROME, mobile: true })).toBe('not-pc');
  });
});
