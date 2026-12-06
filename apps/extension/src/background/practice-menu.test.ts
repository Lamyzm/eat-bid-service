import { describe, expect, test } from 'bun:test';

import { PRACTICE_MENU_ID, registerPracticeMenu, type PracticeMenuHost } from './practice-menu';

function fakeHost() {
  const created: unknown[] = [];
  const opened: string[] = [];
  let installed = () => {};
  let clicked: (info: { menuItemId: string | number }) => void = () => {};
  const host: PracticeMenuHost = {
    runtime: { getURL: (path) => `chrome-extension://abc${path}`, onInstalled: { addListener: (listener) => (installed = listener) } },
    contextMenus: { create: (properties) => created.push(properties), onClicked: { addListener: (listener) => (clicked = listener) } },
    tabs: { create: async ({ url }) => opened.push(url) },
  };
  return { host, created, opened, install: () => installed(), click: (id: string) => clicked({ menuItemId: id }) };
}

describe('연습 화면 메뉴', () => {
  test('설치 때 확장 단추 메뉴에 연습 화면 항목을 하나 만든다', () => {
    const fake = fakeHost();
    registerPracticeMenu(fake.host);
    expect(fake.created).toEqual([]);
    fake.install();
    expect(fake.created).toEqual([{ id: PRACTICE_MENU_ID, title: '연습 화면', contexts: ['action'] }]);
  });

  test('연습 화면 항목을 누르면 확장 안의 연습 화면을 새 탭으로 열고 다른 항목은 무시한다', () => {
    const fake = fakeHost();
    registerPracticeMenu(fake.host);
    fake.click('other');
    expect(fake.opened).toEqual([]);
    fake.click(PRACTICE_MENU_ID);
    expect(fake.opened).toEqual(['chrome-extension://abc/practice.html']);
  });
});
