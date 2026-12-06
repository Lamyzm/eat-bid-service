/** @module 책임: WXT background 진입점으로, 확장 수명주기 이벤트와 사이트 주소를 background 칸에 넘기기만 한다. */
import { registerPanelRequests } from '../background/panel-requests';
import { registerPracticeMenu } from '../background/practice-menu';
import { createServerClient } from '../background/server-client';
import { configureSidePanel } from '../background/side-panel';

export default defineBackground(() => {
  void configureSidePanel(browser);
  registerPracticeMenu(browser);
  // 사이트 주소는 빌드 때 정한다(배포 zip은 운영 사이트, 시험 빌드는 127.0.0.1의 가짜 서버). wxt.config가 넣는다.
  registerPanelRequests(browser, createServerClient(EATBID_SITE_ORIGIN, (input, init) => fetch(input, init)), EATBID_SITE_ORIGIN);
});
