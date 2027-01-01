import { describe, expect, test } from 'bun:test';

import { ASK_PANEL_DOOR, OPEN_PANEL } from '../judge/eat-page-messages';
import { configureSidePanel, registerPanelDoor, type PanelDoorHost } from './side-panel';

describe('사이드 패널 뼈대', () => {
  test('확장 단추를 누를 때만 패널이 열리도록 설정한다', async () => {
    const calls: Array<{ openPanelOnActionClick: boolean }> = [];
    await configureSidePanel({
      sidePanel: {
        setPanelBehavior: async (behavior) => {
          calls.push(behavior);
        },
      },
    });
    expect(calls).toEqual([{ openPanelOnActionClick: true }]);
  });
});

type Listener = Parameters<PanelDoorHost['runtime']['onMessage']['addListener']>[0];

function doorHost(options: { readonly open?: 'missing' | 'fails'; readonly windowType?: string } = {}) {
  const opened: { windowId: number }[] = [];
  let receive: Listener = () => undefined;
  registerPanelDoor({
    runtime: { onMessage: { addListener: (listener) => void (receive = listener) } },
    sidePanel: options.open === 'missing' ? {} : {
      open: async (target) => {
        opened.push(target);
        if (options.open === 'fails') throw new Error('누름 밖에서 불렀습니다');
      },
    },
    windows: { get: async () => ({ type: options.windowType ?? 'normal' }) },
  });
  return {
    opened,
    send: async (type: string, sender: Parameters<Listener>[1] = { tab: { windowId: 3 } }) => {
      const answers: boolean[] = [];
      const pending = receive({ type }, sender, (answer) => answers.push(answer));
      await Bun.sleep(0);
      return { pending, answers };
    },
    sendNow: (type: string) => receive({ type }, { tab: { windowId: 3 } }, () => undefined),
  };
}

describe('eaT 화면의 여는 단추', () => {
  test('단추를 눌렀다는 말을 받으면 그 탭이 있는 창의 패널을 연다', async () => {
    const host = doorHost();
    expect(await host.send(OPEN_PANEL)).toEqual({ pending: true, answers: [true] });
    expect(host.opened).toEqual([{ windowId: 3 }]);
  });

  test('누름이 끊기지 않게 말을 받은 그 자리에서 바로 연다', () => {
    const host = doorHost();
    host.sendNow(OPEN_PANEL);
    expect(host.opened).toHaveLength(1);
  });

  test('크롬이 열기를 거절하면 열지 못했다고 답한다', async () => {
    expect((await doorHost({ open: 'fails' }).send(OPEN_PANEL)).answers).toEqual([false]);
  });

  test('보통 창에서만 단추를 그려도 된다고 답하고 그때 패널을 열지는 않는다', async () => {
    const host = doorHost();
    expect((await host.send(ASK_PANEL_DOOR)).answers).toEqual([true]);
    expect(host.opened).toEqual([]);
    expect((await doorHost({ windowType: 'popup' }).send(ASK_PANEL_DOOR)).answers).toEqual([false]);
  });

  test('열기 기능이 없는 옛 크롬에서는 두 말 모두에 안 된다고 답한다', async () => {
    for (const type of [ASK_PANEL_DOOR, OPEN_PANEL]) expect((await doorHost({ open: 'missing' }).send(type)).answers).toEqual([false]);
  });

  test('다른 말과 탭이 아닌 곳에서 온 말은 넘긴다', async () => {
    const host = doorHost();
    expect(await host.send('eatbid:session')).toEqual({ pending: undefined, answers: [] });
    expect(await host.send(OPEN_PANEL, {})).toEqual({ pending: undefined, answers: [] });
    expect(host.opened).toEqual([]);
  });
});
