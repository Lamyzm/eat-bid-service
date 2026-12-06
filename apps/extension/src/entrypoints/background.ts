/** @module 책임: WXT background 진입점으로, 확장 수명주기 이벤트를 background 칸에 넘기기만 한다. */
import { registerPracticeMenu } from '../background/practice-menu';
import { configureSidePanel } from '../background/side-panel';

export default defineBackground(() => {
  void configureSidePanel(browser);
  registerPracticeMenu(browser);
});
