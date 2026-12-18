import { afterEach, describe, expect, test } from 'bun:test';
import { cleanup, render } from '@testing-library/react';

import { resetSidePanelHintsForTest } from '../hooks/use-side-panel-support';
import { SIDE_PANEL_TOO_OLD_COPY, SidePanelTooOldIfNeeded } from './side-panel-too-old';

const original = navigator.userAgent;

// 파이어폭스·사파리는 Client Hints를 내지 않으므로 userAgentData가 없다.
function asBrowser(userAgent: string, hints?: object) {
  Object.defineProperty(navigator, 'userAgent', { value: userAgent, configurable: true });
  Object.defineProperty(navigator, 'userAgentData', { value: hints, configurable: true });
  resetSidePanelHintsForTest();
}

afterEach(() => {
  cleanup();
  asBrowser(original);
});

describe('도움말 확장 추가하기의 오래된 크롬 안내', () => {
  test('최신 파이어폭스·사파리·아이폰 크롬에는 크롬 안내를 그리지 않는다', () => {
    for (const agent of [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1'
    ]) {
      asBrowser(agent);
      const screen = render(<SidePanelTooOldIfNeeded />);
      expect(screen.container.textContent).toBe('');
      cleanup();
    }
  });

  test('PC의 오래된 크롬에는 안내를 그린다', () => {
    asBrowser(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/113.0.0.0 Safari/537.36',
      { brands: [{ brand: 'Chromium', version: '113' }], platform: 'macOS' }
    );
    const screen = render(<SidePanelTooOldIfNeeded />);
    expect(screen.getByText(SIDE_PANEL_TOO_OLD_COPY.title)).toBeTruthy();
    expect(screen.getByText(SIDE_PANEL_TOO_OLD_COPY.update)).toBeTruthy();
  });
});
