import { afterEach, describe, expect, test } from 'bun:test';
import { act, Suspense, use, useEffect } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';

import { OPEN_TILE_SEARCH_KEY } from '@/shared/ui/expand-board/open-tile-address';

import { HydrateTogether } from './hydrate-together';

function setReadyState(state: DocumentReadyState) {
  Object.defineProperty(document, 'readyState', { configurable: true, get: () => state });
}

afterEach(() => {
  Reflect.deleteProperty(document, 'readyState');
  window.history.replaceState(null, '', window.location.pathname);
});

/** 서버가 그린 펼친 칸을 브라우저가 이어받는다. 칸을 이어받기 시작해야 코드를 받고, 코드는 `arrive`를 부를 때 온다. */
async function takeOver() {
  window.history.replaceState(null, '', `?${OPEN_TILE_SEARCH_KEY}=wins`);
  const chunk = Promise.withResolvers<void>();
  const page = document.createElement('div');
  let isServer = true;
  let takenOver = 0;
  function Tile() {
    if (!isServer) use(chunk.promise);
    useEffect(() => {
      takenOver += 1;
    }, []);
    return <p>낙찰 9건</p>;
  }
  // 셸의 본문 자리 아래에 화면의 경계가 있다. 경계가 `HydrateTogether`의 바로 아래면 값이 바뀌어도 React가 칸을 버리지 않아 실제와 다르다.
  const shell = (
    <HydrateTogether>
      <main>
        <Suspense fallback='읽는 중'>
          <Tile />
        </Suspense>
      </main>
    </HydrateTogether>
  );
  page.innerHTML = renderToString(shell);
  document.body.append(page);
  isServer = false;
  const drawnByServer = page.querySelector('p');
  const root = await act(async () => hydrateRoot(page, shell));
  return {
    arrive: () => act(async () => chunk.resolve()),
    load: () =>
      act(async () => {
        setReadyState('complete');
        window.dispatchEvent(new Event('load'));
      }),
    leave: async () => {
      await act(async () => root.unmount());
      page.remove();
    },
    /** 서버가 그린 칸이 그대로 있고, 읽는 중으로 돌아가지 않았다. */
    isKept: () => page.textContent === '낙찰 9건' && page.querySelector('p') === drawnByServer,
    takenOver: () => takenOver
  };
}

describe('한꺼번에 이어받기', () => {
  test('화면을 다 받은 뒤에 펼친 칸의 코드가 와도 서버가 그린 칸을 버리지 않고 그대로 이어받는다', async () => {
    setReadyState('loading');
    const page = await takeOver();
    await page.load();
    expect(page.isKept()).toBe(true);
    expect(page.takenOver()).toBe(0);

    await page.arrive();
    expect(page.isKept()).toBe(true);
    expect(page.takenOver()).toBe(1);
    await page.leave();
  });

  test('화면을 다 받은 뒤에 붙어도 서버가 그린 펼친 칸을 그대로 이어받는다', async () => {
    setReadyState('complete');
    const page = await takeOver();
    expect(page.isKept()).toBe(true);

    await page.arrive();
    expect(page.isKept()).toBe(true);
    expect(page.takenOver()).toBe(1);
    await page.leave();
  });
});
