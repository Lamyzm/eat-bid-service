import { describe, expect, test } from 'bun:test';

import { ASK_PANEL_DOOR, OPEN_PANEL, PANEL_PRESENCE } from '../judge/eat-page-messages';
import { EMPTY_EAT_PAGE_STATE } from '../judge/eat-page-state';
import { EAT_STATE_CHANNEL } from './eat-state-channel';
import { linkPanelDoor, type DrawPanelDoor, type PanelDoorLook, type PanelDoorPageHost } from './panel-door';

type Port = Parameters<Parameters<PanelDoorPageHost['runtime']['onConnect']['addListener']>[0]>[0];
const UNREACHABLE = new Error('Extension context invalidated.');
const ORIGIN = 'https://eat.example';
const DETAIL = 'ep::tm/EPTM300M02.xfdl';
const LIST = 'ep::tm/EPTM300M01.xfdl';

/** 그려진 단추의 상태를 글자 하나로 적는다. `none`은 그리지 않았거나 지운 것이다. */
async function page({ canOpen = true, opens = true, visible = true, screen = DETAIL }: {
  readonly canOpen?: unknown;
  readonly opens?: unknown;
  readonly visible?: boolean;
  readonly screen?: string | null;
} = {}) {
  const sent: string[] = [];
  const posted: unknown[] = [];
  let hear: (event: unknown) => void = () => undefined;
  const timers = new Map<number, () => void>();
  let nextTimer = 0;
  let look: PanelDoorLook | 'none' = 'none';
  let connect: (port: Port) => void = () => undefined;
  let seen = () => {};
  let press = { open: () => {}, dismiss: () => {} };
  const runtime: { id: string | undefined } & Omit<PanelDoorPageHost['runtime'], 'id'> = {
    id: 'abc',
    sendMessage: async ({ type }) => {
      sent.push(type);
      const answer = type === ASK_PANEL_DOOR ? canOpen : opens;
      if (answer === UNREACHABLE) throw answer;
      return await answer;
    },
    onConnect: { addListener: (listener) => void (connect = listener) },
  };
  const document = {
    visibilityState: visible ? 'visible' : 'hidden',
    addEventListener: (_type: string, listener: () => void) => void (seen = listener),
    removeEventListener: () => void (seen = () => {}),
  };
  const window = {
    document,
    location: { origin: ORIGIN },
    addEventListener: (_type: string, listener: (event: unknown) => void) => void (hear = listener),
    postMessage: (message: unknown) => void posted.push(message),
    setTimeout: (run: () => void) => {
      nextTimer += 1;
      timers.set(nextTimer, run);
      return nextTimer;
    },
    clearTimeout: (id: number) => void timers.delete(id),
  };
  const draw: DrawPanelDoor = (_window, actions) => {
    press = { ...actions };
    look = 'hidden';
    return { show: (next) => void (look = next), remove: () => void (look = 'none') };
  };
  const linked = linkPanelDoor({ runtime } as PanelDoorPageHost, window as unknown as Window, draw);
  const go = (screenUrl: string | null, from: unknown = window) =>
    hear({ source: from, origin: ORIGIN, data: { channel: EAT_STATE_CHANNEL, kind: 'state', state: { ...EMPTY_EAT_PAGE_STATE, screenUrl } } });
  go(screen);
  await linked;
  const settle = () => {
    const runs = [...timers.values()];
    timers.clear();
    for (const run of runs) run();
  };
  return {
    sent,
    posted,
    go,
    runtime,
    settle,
    look: () => look,
    press: async (what: 'open' | 'dismiss') => {
      press[what]();
      await Bun.sleep(0);
    },
    setVisible: (shown: boolean) => {
      document.visibilityState = shown ? 'visible' : 'hidden';
      seen();
    },
    openPanel: (name: string = PANEL_PRESENCE) => {
      let closed = () => {};
      connect({ name, onDisconnect: { addListener: (listener) => void (closed = listener) } });
      return () => closed();
    },
  };
}

describe('eaT 화면의 eatbid 열기 단추', () => {
  test('패널을 열 수 있는 창이면 잠깐 기다렸다가 단추를 보인다', async () => {
    const eat = await page();
    expect(eat.sent).toEqual([ASK_PANEL_DOOR]);
    expect(eat.look()).toBe('hidden');
    eat.settle();
    expect(eat.look()).toBe('door');
  });

  test('공고 상세에서만 보이고 목록이나 첫 화면으로 가면 숨는다', async () => {
    const eat = await page({ screen: LIST });
    expect(eat.posted).toEqual([{ channel: EAT_STATE_CHANNEL, kind: 'request' }]);
    eat.settle();
    expect(eat.look()).toBe('hidden');
    for (const detail of [DETAIL, 'ep::tm/EPTM301M02.xfdl']) {
      eat.go(detail);
      eat.settle();
      expect(eat.look()).toBe('door');
      for (const elsewhere of [LIST, null, 'ep::tm/EPTM999M02.xfdl']) {
        eat.go(elsewhere);
        expect(eat.look()).toBe('hidden');
        eat.settle();
        expect(eat.look()).toBe('hidden');
      }
    }
  });

  test('상세를 벗어났다가 돌아오면 실패 안내 대신 단추가 다시 보인다', async () => {
    const eat = await page({ opens: false });
    eat.settle();
    await eat.press('open');
    expect(eat.look()).toBe('failed');
    eat.go(LIST);
    eat.go(DETAIL);
    eat.settle();
    expect(eat.look()).toBe('door');
  });

  test('다른 창이 보낸 화면 상태는 믿지 않는다', async () => {
    const eat = await page({ screen: LIST });
    eat.go(DETAIL, {});
    eat.settle();
    expect(eat.look()).toBe('hidden');
  });

  test('열 수 없는 창이거나 답을 받지 못하면 단추를 그리지 않는다', async () => {
    for (const canOpen of [false, null, 'yes', UNREACHABLE]) {
      const eat = await page({ canOpen });
      eat.settle();
      expect(eat.look()).toBe('none');
    }
  });

  test('단추를 누르면 패널을 열어 달라고 알린다', async () => {
    const eat = await page();
    eat.settle();
    await eat.press('open');
    expect(eat.sent).toEqual([ASK_PANEL_DOOR, OPEN_PANEL]);
    expect(eat.look()).toBe('door');
  });

  test('눌렀는데 열지 못하면 여는 다른 길을 알린다', async () => {
    for (const opens of [false, UNREACHABLE]) {
      const eat = await page({ opens });
      eat.settle();
      await eat.press('open');
      expect(eat.look()).toBe('failed');
    }
  });

  test('확장이 갱신돼 끊긴 탭에서 누르면 새로고침하라고 알린다', async () => {
    const eat = await page({ opens: UNREACHABLE });
    eat.settle();
    eat.runtime.id = undefined;
    await eat.press('open');
    expect(eat.look()).toBe('stale');
  });

  test('답을 기다리는 사이 상세를 벗어나면 늦게 온 실패로 글을 띄우지 않는다', async () => {
    let answer: (opened: boolean) => void = () => undefined;
    const eat = await page({ opens: new Promise<boolean>((resolve) => void (answer = resolve)) });
    eat.settle();
    await eat.press('open');
    eat.go(LIST);
    answer(false);
    await Bun.sleep(0);
    expect(eat.look()).toBe('hidden');
    eat.go(DETAIL);
    eat.settle();
    expect(eat.look()).toBe('door');
  });

  test('패널이 열려 있는 동안 숨기고 닫히면 다시 보인다', async () => {
    const eat = await page();
    eat.settle();
    const close = eat.openPanel();
    expect(eat.look()).toBe('hidden');
    eat.settle();
    expect(eat.look()).toBe('hidden');
    close();
    expect(eat.look()).toBe('hidden');
    eat.settle();
    expect(eat.look()).toBe('door');
  });

  test('패널이 이미 열려 있는 탭에서는 단추가 잠깐도 보이지 않는다', async () => {
    const eat = await page();
    eat.openPanel();
    eat.settle();
    expect(eat.look()).toBe('hidden');
  });

  test('이름이 다른 통로는 패널로 보지 않는다', async () => {
    const eat = await page();
    eat.openPanel('other');
    eat.settle();
    expect(eat.look()).toBe('door');
  });

  test('뒤에 있는 탭에서는 숨기고 앞으로 나오면 잠깐 기다렸다가 보인다', async () => {
    const eat = await page({ visible: false });
    eat.settle();
    expect(eat.look()).toBe('hidden');
    eat.setVisible(true);
    expect(eat.look()).toBe('hidden');
    eat.settle();
    expect(eat.look()).toBe('door');
    eat.setVisible(false);
    expect(eat.look()).toBe('hidden');
  });

  test('숨긴 단추는 탭을 옮기거나 패널을 닫아도 다시 나오지 않는다', async () => {
    const eat = await page();
    eat.settle();
    await eat.press('dismiss');
    expect(eat.look()).toBe('none');
    eat.setVisible(false);
    eat.setVisible(true);
    eat.openPanel()();
    eat.go(LIST);
    eat.go(DETAIL);
    eat.settle();
    expect(eat.look()).toBe('none');
  });

  test('확장이 갱신돼 끊긴 탭에서는 단추를 거둔다', async () => {
    const eat = await page();
    eat.settle();
    eat.setVisible(false);
    eat.runtime.id = undefined;
    eat.setVisible(true);
    eat.settle();
    expect(eat.look()).toBe('none');
  });
});
