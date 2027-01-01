import { describe, expect, test } from 'bun:test';

import { EAT_AMOUNT_CHANGED, EAT_PAGE_CHANGED } from '../judge/eat-page-messages';
import { browserPanelPorts, type PanelBrowserHost } from './browser-ports';

type Updated = Parameters<PanelBrowserHost['tabs']['onUpdated']['addListener']>[0];
type Message = (message: unknown, sender: { readonly tab?: { readonly id?: number } }) => void;

/** 패널이 듣는 크롬 신호를 시험이 직접 울린다. `active`는 패널 창에서 지금 보고 있는 탭이다. */
function panelHost(options: { readonly search?: string; readonly active?: number; readonly visibilityState?: DocumentVisibilityState } = {}) {
  let active = options.active;
  const updated: Updated[] = [];
  const activated: ((active: { readonly windowId: number }) => void)[] = [];
  const focused: ((windowId: number) => void)[] = [];
  const messages: Message[] = [];
  const visibility: (() => void)[] = [];
  const joined: number[] = [];
  const left: number[] = [];
  const host: PanelBrowserHost = {
    runtime: { sendMessage: async () => undefined, onMessage: { addListener: (listener: Message) => void messages.push(listener) } },
    tabs: {
      query: async () => (active === undefined ? [] : [{ id: active, windowId: 1 }]),
      sendMessage: async () => null,
      connect: (tabId) => {
        joined.push(tabId);
        return { disconnect: () => void left.push(tabId), onDisconnect: { addListener: () => undefined } };
      },
      onActivated: { addListener: (listener) => void activated.push(listener) },
      onUpdated: { addListener: (listener) => void updated.push(listener) },
    },
    windows: { onFocusChanged: { addListener: (listener) => void focused.push(listener) } },
  };
  const document = {
    location: { search: options.search ?? '' },
    visibilityState: options.visibilityState ?? 'visible',
    addEventListener: (_type: string, listener: () => void) => void visibility.push(listener),
  };
  const ports = browserPanelPorts(host, document as unknown as Document, { writeText: async () => undefined });
  const heard = { refresh: 0, amount: 0 };
  const returned = { count: 0 };
  ports.onReturn(() => { returned.count += 1; });
  ports.onRefresh(() => { heard.refresh += 1; });
  ports.onAmountChange(() => { heard.amount += 1; });
  /** 신호를 울리고 탭을 물어보는 비동기 확인이 끝날 때까지 기다린다. */
  const settle = async (ring: () => void) => {
    ring();
    await Bun.sleep(0);
    return { ...heard };
  };
  return {
    joined,
    left,
    viewTab: (tabId: number) => void (active = tabId),
    load: (tabId: number, status = 'complete') => settle(() => updated.forEach((listener) => listener(tabId, { status }))),
    activate: (windowId = 1) => settle(() => activated.forEach((listener) => listener({ windowId }))),
    focusWindow: async (windowId: number) => {
      await settle(() => focused.forEach((listener) => listener(windowId)));
      return returned.count;
    },
    show: (visibilityState: DocumentVisibilityState = 'visible') =>
      settle(() => {
        document.visibilityState = visibilityState;
        visibility.forEach((listener) => listener());
      }),
    say: (type: string, tabId?: number) =>
      settle(() => messages.forEach((listener) => listener({ type }, tabId === undefined ? {} : { tab: { id: tabId } }))),
  };
}

describe('패널이 다시 모을 때의 신호', () => {
  test('열리자마자 보고 있는 탭에 패널이 열려 있다는 통로를 잇고 탭을 옮기면 새 탭에 다시 잇는다', async () => {
    const panel = panelHost({ active: 7 });
    await Bun.sleep(0);
    expect(panel.joined).toEqual([7]);
    panel.viewTab(8);
    await panel.activate();
    expect({ joined: panel.joined, left: panel.left }).toEqual({ joined: [7, 8], left: [7] });
  });

  test('다른 패널에 자리를 내줘 숨은 동안에는 통로를 끊고 다시 보이면 잇는다', async () => {
    const panel = panelHost({ active: 7 });
    await Bun.sleep(0);
    expect((await panel.show('hidden')).refresh).toBe(0);
    expect(panel.left).toEqual([7]);
    await panel.show();
    expect(panel.joined).toEqual([7, 7]);
  });

  test('문서가 hidden으로 시작한 패널은 보인다는 신호를 기다리지 않고 통로를 잇는다', async () => {
    const panel = panelHost({ active: 7, visibilityState: 'hidden' });
    await Bun.sleep(0);
    expect(panel.joined).toEqual([7]);
  });

  test('탭을 묻는 사이에 숨으면 늦게 온 답으로 통로를 잇지 않는다', async () => {
    const panel = panelHost({ active: 7 });
    await panel.show('hidden');
    expect(panel.joined).toEqual([]);
  });

  test('다른 탭이 로딩을 마쳐도 다시 모으지 않고 보고 있는 탭이 마치면 다시 모은다', async () => {
    const panel = panelHost({ active: 7 });
    expect((await panel.load(8)).refresh).toBe(0);
    expect((await panel.load(7, 'loading')).refresh).toBe(0);
    expect((await panel.load(7)).refresh).toBe(1);
  });

  test('읽을 탭을 주소로 정한 패널은 그 탭의 로딩만 따른다', async () => {
    const panel = panelHost({ search: '?tab=7', active: 9 });
    expect((await panel.load(9)).refresh).toBe(0);
    expect((await panel.load(7)).refresh).toBe(1);
  });

  test('다른 eaT 탭의 바뀜 알림은 버리고 보고 있는 탭의 알림만 따른다', async () => {
    const panel = panelHost({ active: 7 });
    expect(await panel.say(EAT_PAGE_CHANGED, 8)).toEqual({ refresh: 0, amount: 0 });
    expect(await panel.say(EAT_AMOUNT_CHANGED, 8)).toEqual({ refresh: 0, amount: 0 });
    expect(await panel.say(EAT_PAGE_CHANGED, 7)).toEqual({ refresh: 1, amount: 0 });
    expect(await panel.say(EAT_AMOUNT_CHANGED, 7)).toEqual({ refresh: 1, amount: 1 });
  });

  test('탭을 바꾸거나 로그인하고 돌아와 패널이 다시 보이면 다시 모은다', async () => {
    const panel = panelHost({ active: 7 });
    expect((await panel.activate()).refresh).toBe(1);
    expect((await panel.show()).refresh).toBe(2);
  });

  test('다른 창에서 탭을 바꾼 것은 따르지 않는다', async () => {
    const panel = panelHost({ active: 7 });
    expect((await panel.activate(2)).refresh).toBe(0);
  });

  test('다른 창에 있다가 패널이 있는 창으로 돌아온 때만 돌아왔다고 알린다', async () => {
    const panel = panelHost({ active: 7 });
    expect(await panel.focusWindow(2)).toBe(0);
    expect(await panel.focusWindow(-1)).toBe(0);
    expect(await panel.focusWindow(1)).toBe(1);
  });
});
