import { describe, expect, test } from 'bun:test';

import { configureSidePanel } from './side-panel';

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
