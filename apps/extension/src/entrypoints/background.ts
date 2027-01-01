/** @module 책임: WXT background 진입점으로, 확장 수명주기 이벤트와 사이트 주소를 background 칸에 넘기기만 한다. */
import { registerFirstInstall } from '../background/first-install';
import { createNoticeTabs } from '../background/notice-tabs';
import { registerPanelRequests } from '../background/panel-requests';
import { registerPracticeMenu } from '../background/practice-menu';
import { registerSelfUpdate } from '../background/self-update';
import { createServerClient } from '../background/server-client';
import { configureSidePanel, registerPanelDoor } from '../background/side-panel';
import { registerSiteChannel } from '../background/site-channel';

export default defineBackground(() => {
  void configureSidePanel(browser);
  registerPanelDoor(browser);
  registerFirstInstall(browser, EATBID_SITE_ORIGIN);
  registerPracticeMenu(browser);
  // 사이트 주소는 빌드 때 정한다(배포 zip은 운영 사이트, 시험 빌드는 127.0.0.1의 가짜 서버). wxt.config가 넣는다.
  // 버전은 manifest가 정한다(package.json version). 서버가 이 값으로 옛 확장을 막는다(#488).
  const client = createServerClient(EATBID_SITE_ORIGIN, (input, init) => fetch(input, init), browser.runtime.getManifest().version);
  registerPanelRequests(browser, client, EATBID_SITE_ORIGIN);
  registerSelfUpdate(browser);
  const clock = { now: () => performance.now(), sleep: (milliseconds: number) => new Promise<void>((resolve) => setTimeout(resolve, milliseconds)) };
  registerSiteChannel(browser, EATBID_SITE_ORIGIN, createNoticeTabs(browser, EATBID_EAT_START_URL, clock, () => crypto.randomUUID()));
});
