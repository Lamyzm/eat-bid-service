/**
 * @module 책임: eaT 탭의 확장 쪽 content script(격리 world)가 background의 공고 열기 주문을 페이지 쪽 다리에 건네고 그 답을 돌려주는 연결을
 * 소유한다(ADR 0143). 주문은 background에서만 온다. 이 칸이 스스로 공고를 여는 길은 없다.
 */
import { eatTabReplyOf, OPEN_EAT_NOTICE, openNoticeOrderOf, type EatTabReply } from '../judge/open-notice';
import { channelMessage, EAT_STATE_CHANNEL, type EatOpenNoticeRequest } from './eat-state-channel';

/** 이 모듈이 쓰는 크롬 runtime의 최소 모양이다. 시험에서 가짜를 넣을 수 있게 전역 대신 인자로 받는다. */
export interface NoticeLinkHost {
  readonly runtime: {
    onMessage: {
      addListener(listener: (message: unknown, sender: unknown, sendResponse: (answer: EatTabReply) => void) => boolean | undefined): void;
    };
  };
}

/** 페이지 쪽은 한 번에 답하므로 이보다 늦으면 그쪽 다리가 아직 없는 것이다. background가 같은 주문을 다시 보낸다. */
const REPLY_WAIT_MS = 800;
const NOT_READY: EatTabReply = Object.freeze({ state: 'not-ready', signedIn: false });

export function linkEatPageToNoticeOrders(host: NoticeLinkHost, window: Window): void {
  let asked = 0;
  const waiting = new Map<string, (reply: EatTabReply) => void>();
  window.addEventListener('message', (event) => {
    const message = channelMessage(event, window);
    if (message?.kind !== 'open-notice-result' || typeof message.id !== 'string') return;
    waiting.get(message.id)?.(eatTabReplyOf(message.reply) ?? NOT_READY);
  });
  host.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (typeof message !== 'object' || message === null || (message as { type?: unknown }).type !== OPEN_EAT_NOTICE) return undefined;
    const order = openNoticeOrderOf(message);
    if (order === null) return undefined;
    asked += 1;
    const id = `open-${asked}`;
    const settle = (reply: EatTabReply) => {
      if (!waiting.delete(id)) return;
      window.clearTimeout(timer);
      sendResponse(reply);
    };
    const timer = window.setTimeout(() => settle(NOT_READY), REPLY_WAIT_MS);
    waiting.set(id, settle);
    const request: EatOpenNoticeRequest = { channel: EAT_STATE_CHANNEL, kind: 'open-notice', id, order };
    window.postMessage(request, window.location.origin);
    // 답을 나중에 보낸다고 크롬에 알린다.
    return true;
  });
}
