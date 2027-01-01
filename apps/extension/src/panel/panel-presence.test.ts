import { describe, expect, test } from 'bun:test';

import { PANEL_PRESENCE } from '../judge/eat-page-messages';
import { panelPresence } from './panel-presence';

function panelOn(first: number | undefined) {
  let viewed = first;
  const lines: { readonly tabId: number; readonly name: string; open: boolean; drop: () => void }[] = [];
  const check = panelPresence(
    {
      runtime: {},
      tabs: {
        connect: (tabId, { name }) => {
          let heard = () => {};
          const line = { tabId, name, open: true, drop: () => {
            line.open = false;
            heard();
          } };
          lines.push(line);
          return { disconnect: () => void (line.open = false), onDisconnect: { addListener: (listener) => void (heard = listener) } };
        },
      },
    },
    async () => viewed,
  );
  return {
    lines,
    openTabs: () => lines.filter((line) => line.open).map((line) => line.tabId),
    view: async (tabId: number | undefined) => {
      viewed = tabId;
      check();
      await Bun.sleep(0);
    },
  };
}

describe('패널이 열려 있다는 통로', () => {
  test('보고 있는 탭에 한 번만 잇는다', async () => {
    const panel = panelOn(7);
    await panel.view(7);
    await panel.view(7);
    expect(panel.lines.map(({ tabId, name }) => ({ tabId, name }))).toEqual([{ tabId: 7, name: PANEL_PRESENCE }]);
  });

  test('다른 탭으로 옮기면 앞 통로를 끊고 새 탭에 잇는다', async () => {
    const panel = panelOn(7);
    await panel.view(7);
    await panel.view(8);
    expect(panel.openTabs()).toEqual([8]);
    await panel.view(undefined);
    expect(panel.openTabs()).toEqual([]);
  });

  test('탭을 다시 불러와 통로가 끊기면 다음 확인에서 다시 잇는다', async () => {
    const panel = panelOn(7);
    await panel.view(7);
    panel.lines[0]?.drop();
    await panel.view(7);
    expect(panel.lines).toHaveLength(2);
    expect(panel.openTabs()).toEqual([7]);
  });
});
