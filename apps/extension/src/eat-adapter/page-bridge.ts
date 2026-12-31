/**
 * @module 책임: eaT 페이지 쪽(MAIN world)에서 Nexacro 상태를 읽어 물으면 답하고 바뀌면 알리며, 확장 쪽이 건넨 금액 넣기 부탁을
 * fill-amount에, 공고 열기 주문을 open-notice에 넘기는 다리를 소유한다. 읽기는 read-nexacro가, 해석은 확장 쪽이 한다.
 *
 * 확장 API(`chrome.*`)는 이 world에 없다. 그래서 같은 창의 `postMessage`로만 넘긴다. 넘기는 것은 꺼낸 문자열 여덟 개뿐이고
 * eaT 객체나 함수는 넘기지 않는다.
 */
import type { EatPageState } from '../judge/eat-page-state';
import { openNoticeOrderOf } from '../judge/open-notice';
import { channelMessage, EAT_STATE_CHANNEL, type EatFillResult, type EatOpenNoticeResult, type EatStateNotice } from './eat-state-channel';
import { fillAmount, type FillHost } from './fill-amount';
import { createNoticeOpener } from './open-notice';
import { readNexacroState, type NexacroHost } from './read-nexacro';

/**
 * 몇 ms마다 다시 읽는지다. Nexacro는 입력칸 value와 데이터셋을 DOM 고침 없이 바꾸므로 DOM 감시만으로는 공고번호·판정이 바뀐 것을
 * 놓친다. 읽기는 속성 몇 개라 가볍다.
 */
const POLL_MS = 1000;

export function sameState(left: EatPageState, right: EatPageState): boolean {
  return (Object.keys(left) as (keyof EatPageState)[]).every((key) => left[key] === right[key]);
}

/** 돌려준 함수로 다리를 끊는다. */
export function startPageBridge(window: Window & NexacroHost & FillHost): () => void {
  let last = readNexacroState(window);
  const opener = createNoticeOpener(window);
  const post = (state: EatPageState) => {
    const notice: EatStateNotice = { channel: EAT_STATE_CHANNEL, kind: 'state', state };
    window.postMessage(notice, window.location.origin);
  };
  const check = () => {
    const next = readNexacroState(window);
    if (sameState(last, next)) return;
    last = next;
    post(next);
  };
  // 화면을 바꿔 끼울 때는 DOM이 몰려 바뀐다. 그때는 한 화면 그림에 한 번만 다시 읽는다(Nexacro는 마우스만 움직여도 DOM을 고친다).
  let scheduled = false;
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    window.requestAnimationFrame(() => {
      scheduled = false;
      check();
    });
  };
  const onMessage = (event: MessageEvent) => {
    const message = channelMessage(event, window);
    if (message?.kind === 'request') {
      last = readNexacroState(window);
      post(last);
      return;
    }
    if (message?.kind === 'open-notice') {
      const order = openNoticeOrderOf(message.order);
      if (order === null || typeof message.id !== 'string') return;
      const result: EatOpenNoticeResult = { channel: EAT_STATE_CHANNEL, kind: 'open-notice-result', id: message.id, reply: opener.handle(order) };
      window.postMessage(result, window.location.origin);
      return;
    }
    if (message?.kind !== 'fill' || typeof message.id !== 'string' || typeof message.bidNo !== 'string' || typeof message.amount !== 'string') return;
    const reply = fillAmount(window, { bidNo: message.bidNo, amount: message.amount });
    // 넣은 뒤의 상태를 답보다 먼저 보낸다. 패널이 답을 받고 다시 읽을 때 옛 칸 값으로 "다름"이 비치지 않게 한다.
    check();
    const result: EatFillResult = { channel: EAT_STATE_CHANNEL, kind: 'fill-result', id: message.id, reply };
    window.postMessage(result, window.location.origin);
    schedule();
  };
  window.addEventListener('message', onMessage);
  const observer = new MutationObserver(schedule);
  observer.observe(window.document.documentElement, { subtree: true, childList: true });
  // 사용자가 금액 칸에 치는 것은 DOM 구조를 바꾸지 않아 키를 놓을 때 다시 읽는다. 패널의 "eaT 칸" 값이 바로 따라온다.
  window.document.addEventListener('keyup', schedule, true);
  const timer = window.setInterval(() => {
    check();
    opener.reopenAfterSignIn();
  }, POLL_MS);
  post(last);
  return () => {
    window.removeEventListener('message', onMessage);
    window.document.removeEventListener('keyup', schedule, true);
    observer.disconnect();
    window.clearInterval(timer);
  };
}
