/** @module 책임: WXT content script 진입점으로, eaT 화면에 붙어 페이지 쪽 다리를 사이드 패널과 background에 잇는 eat-adapter 칸의 연결을 켜기만 한다. */
import { linkEatPageToNoticeOrders } from '../eat-adapter/notice-link';
import { linkPanelDoor } from '../eat-adapter/panel-door';
import { drawPanelDoor } from '../eat-adapter/panel-door-view';
import { linkEatPageToPanel } from '../eat-adapter/panel-link';

export default defineContentScript({
  // 진짜 eaT 하나만 둔다. 시험용 가짜 eaT 주소는 시험 빌드에서만 wxt.config가 더한다 — 배포 zip이 내 PC의 다른 페이지에 붙지 않게.
  matches: ['https://ns.eat.co.kr/*'],
  runAt: 'document_idle',
  main() {
    linkEatPageToPanel(browser as unknown as Parameters<typeof linkEatPageToPanel>[0], window);
    linkEatPageToNoticeOrders(browser as unknown as Parameters<typeof linkEatPageToNoticeOrders>[0], window);
    void linkPanelDoor(browser, window, drawPanelDoor);
  },
});
