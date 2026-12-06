/**
 * @module 책임: eaT 탭의 content script와 사이드 패널이 주고받는 메시지 이름 둘을 소유한다. 두 칸(eat-adapter, panel)이 모두 judge만
 * 부를 수 있어 이름을 여기 한 곳에 둔다.
 */

/** 패널이 지금 탭의 eaT 읽기를 묻는다. 답은 `EatPageReading`이다. */
export const READ_EAT_PAGE = 'eatbid:read-eat-page';

/** content script가 eaT 화면의 읽기가 바뀌었다고 알린다. 패널은 다시 묻는다 — 알림에 값을 싣지 않아 늦게 온 알림이 새 값을 덮지 않는다. */
export const EAT_PAGE_CHANGED = 'eatbid:eat-page-changed';
