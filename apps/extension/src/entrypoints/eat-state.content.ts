/**
 * @module 책임: WXT content script 진입점으로, eaT 페이지 쪽(MAIN world)에 붙어 Nexacro 상태를 읽는 eat-adapter 칸의 다리를 켜기만 한다.
 *
 * eaT의 사업자번호·판정은 화면 글자가 아니라 페이지 JavaScript의 Nexacro 데이터에만 있어(2026-12-06 실측) 격리 world에서는 읽을 수
 * 없다. 이 world에서는 확장 API를 쓰지 않고, 읽은 값만 같은 창의 postMessage로 확장 쪽 content script에 넘긴다.
 */
import { startPageBridge } from '../eat-adapter/page-bridge';

export default defineContentScript({
  matches: ['https://ns.eat.co.kr/*'],
  world: 'MAIN',
  runAt: 'document_idle',
  main() {
    startPageBridge(window);
  },
});
