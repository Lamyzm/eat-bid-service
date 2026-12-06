/**
 * @module 책임: eaT 페이지 쪽(MAIN world)에서 Nexacro 상태를 읽어, 물으면 답하고 바뀌면 확장 쪽 content script에 알리는 다리를
 * 소유한다. 읽기는 read-nexacro가, 해석은 확장 쪽이 한다.
 *
 * 확장 API(`chrome.*`)는 이 world에 없다. 그래서 같은 창의 `postMessage`로만 넘긴다. 넘기는 것은 꺼낸 문자열 여덟 개뿐이고
 * eaT 객체나 함수는 넘기지 않는다.
 */
import type { EatPageState } from '../judge/eat-page-state';
import { channelMessage, EAT_STATE_CHANNEL, type EatStateNotice } from './eat-state-channel';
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
export function startPageBridge(window: Window & NexacroHost): () => void {
  let last = readNexacroState(window);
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
  const onMessage = (event: MessageEvent) => {
    if (channelMessage(event, window)?.kind !== 'request') return;
    last = readNexacroState(window);
    post(last);
  };
  window.addEventListener('message', onMessage);
  // 화면을 바꿔 끼울 때는 DOM이 몰려 바뀐다. 그때는 한 화면 그림에 한 번만 다시 읽는다(Nexacro는 마우스만 움직여도 DOM을 고친다).
  let scheduled = false;
  const observer = new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    window.requestAnimationFrame(() => {
      scheduled = false;
      check();
    });
  });
  observer.observe(window.document.documentElement, { subtree: true, childList: true });
  const timer = window.setInterval(check, POLL_MS);
  post(last);
  return () => {
    window.removeEventListener('message', onMessage);
    observer.disconnect();
    window.clearInterval(timer);
  };
}
