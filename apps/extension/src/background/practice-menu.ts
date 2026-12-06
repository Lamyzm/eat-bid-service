/** @module 책임: 확장 단추의 메뉴에 "연습 화면" 항목을 달고, 누르면 확장 안의 연습 화면을 새 탭으로 여는 background 칸의 설정을 소유한다. */

export const PRACTICE_MENU_ID = 'eatbid-practice';
export const PRACTICE_PAGE_PATH = '/practice.html';

/** 이 모듈이 쓰는 크롬 API의 최소 모양이다. 시험에서 가짜를 넣을 수 있게 전역 대신 인자로 받는다. */
export interface PracticeMenuHost {
  readonly runtime: {
    getURL(path: typeof PRACTICE_PAGE_PATH): string;
    onInstalled: { addListener(listener: () => void): void };
  };
  readonly contextMenus: {
    create(properties: { id: string; title: string; contexts: ['action'] }): unknown;
    onClicked: { addListener(listener: (info: { menuItemId: string | number }) => void): void };
  };
  readonly tabs: { create(properties: { url: string }): Promise<unknown> };
}

/**
 * 연습 화면은 인터넷·로그인 없이 확장을 눌러 보는 곳이라, 확장 안의 페이지(chrome-extension://)로만 연다. 메뉴
 * 항목은 설치·갱신 때 한 번 만든다(MV3 service worker는 깨어날 때마다 다시 돌기 때문이다).
 */
export function registerPracticeMenu(host: PracticeMenuHost): void {
  host.runtime.onInstalled.addListener(() => {
    host.contextMenus.create({ id: PRACTICE_MENU_ID, title: '연습 화면', contexts: ['action'] });
  });
  host.contextMenus.onClicked.addListener((info) => {
    if (info.menuItemId !== PRACTICE_MENU_ID) return;
    void host.tabs.create({ url: host.runtime.getURL(PRACTICE_PAGE_PATH) });
  });
}
