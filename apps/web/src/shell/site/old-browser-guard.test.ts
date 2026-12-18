import { describe, expect, test } from 'bun:test';

import { OLD_BROWSER_COPY, buildOldBrowserGuardScript } from './old-browser-guard';

interface FakePage {
  readonly stopped: boolean;
  readonly html: string | null;
  readonly line: string | null;
  readonly update: string | null;
}

// script가 읽는 전역을 인자로 가려 오래된 브라우저와 새 브라우저를 흉내 낸다.
function runGuard(options: { readonly modern: boolean; readonly userAgent: string }): FakePage {
  let stopped = false;
  let html: string | null = null;
  const lineNode = { textContent: null as string | null };
  const updateNode = { textContent: null as string | null };
  const fakeArray = { prototype: options.modern ? { findLast() {}, at() {} } : {} };
  const fakeObject = options.modern ? { hasOwn() {} } : {};
  const fakeClone = options.modern ? () => undefined : undefined;
  const documentElement = {
    set innerHTML(value: string) {
      html = value;
    }
  };
  const fakeDocument = {
    documentElement,
    getElementById: (id: string) =>
      html === null
        ? null
        : id === 'old-browser-line'
          ? lineNode
          : id === 'old-browser-update'
            ? updateNode
            : null
  };
  const fakeWindow = {
    stop() {
      stopped = true;
    }
  };
  const run = new Function(
    'structuredClone',
    'Array',
    'Object',
    'navigator',
    'window',
    'document',
    buildOldBrowserGuardScript()
  );
  run(fakeClone, fakeArray, fakeObject, { userAgent: options.userAgent }, fakeWindow, fakeDocument);
  return { stopped, html, line: lineNode.textContent, update: updateNode.textContent };
}

const CHROME_96 =
  'Mozilla/5.0 (Windows NT 6.3; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/96.0.4664.0 Safari/537.36';

describe('오래된 브라우저 안내 script', () => {
  test('하한 기능이 다 있으면 문서를 건드리지 않는다', () => {
    const page = runGuard({ modern: true, userAgent: CHROME_96 });
    expect(page).toEqual({ stopped: false, html: null, line: null, update: null });
  });

  test('기능이 모자라면 받기를 멈추고 안내 한 장으로 바꾼다', () => {
    const page = runGuard({ modern: false, userAgent: CHROME_96 });
    expect(page.stopped).toBe(true);
    expect(page.html).toContain(OLD_BROWSER_COPY.title);
    expect(page.update).toBe(OLD_BROWSER_COPY.update);
    expect(page.html).toContain(OLD_BROWSER_COPY.windows);
    expect(page.html).toContain(OLD_BROWSER_COPY.action);
    expect(page.line).toBe(OLD_BROWSER_COPY.knownBrowser.replace('{browser}', '크롬 96'));
  });

  test('엣지는 크롬 판이 아니라 엣지 판으로 부른다', () => {
    const page = runGuard({
      modern: false,
      userAgent: `${CHROME_96} Edg/96.0.1054.62`
    });
    expect(page.line).toBe(OLD_BROWSER_COPY.knownBrowser.replace('{browser}', '엣지 96'));
  });

  test('크롬이 아닌 브라우저에는 크롬 대신 브라우저 업데이트를 할 일로 준다', () => {
    const page = runGuard({
      modern: false,
      userAgent: 'Mozilla/5.0 (Windows NT 6.3; rv:90.0) Gecko/20100101 Firefox/90.0'
    });
    expect(page.line).toBe(OLD_BROWSER_COPY.knownBrowser.replace('{browser}', '파이어폭스 90'));
    expect(page.update).toBe(OLD_BROWSER_COPY.updateOther);
  });

  test('이름을 못 읽는 브라우저는 이름 없는 문장을 쓴다', () => {
    const page = runGuard({ modern: false, userAgent: 'Mozilla/4.0 (compatible; MSIE 8.0)' });
    expect(page.line).toBe(OLD_BROWSER_COPY.unknownBrowser);
  });

  test('script 안에 태그 모양 글자가 없어 HTML 응답에 끼어드는 글자에 잘리지 않는다', () => {
    expect(buildOldBrowserGuardScript()).not.toContain('<');
  });

  test('script는 화살표 함수·let·const·전개·class 없이 ES5 문법만 쓴다', () => {
    const script = buildOldBrowserGuardScript();
    expect(script).not.toMatch(/=>|\blet\b|\bconst\b|`|\.\.\.|\bclass\b|\*\*/);
  });
});
