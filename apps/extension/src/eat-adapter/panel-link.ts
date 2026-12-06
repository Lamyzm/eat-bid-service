/**
 * @module 책임: eaT 탭의 확장 쪽 content script(격리 world)가 페이지 쪽 다리에서 받은 상태를 읽기로 바꿔 들고 있다가, 사이드 패널과
 * 주고받는 두 메시지(읽기 요청에 답하기, 읽기가 바뀌었다고 알리기)를 소유한다.
 *
 * 이 칸은 읽기만 한다. eaT에 값을 넣거나 단추를 누르는 메시지는 여기 없다(ADR 0077, 넣기는 #271).
 */
import { readingFromState, sameReading, type EatPageReading } from '../judge/eat-page';
import { EMPTY_EAT_PAGE_STATE, parseEatPageState } from '../judge/eat-page-state';
import { EAT_PAGE_CHANGED, READ_EAT_PAGE } from '../judge/eat-page-messages';
import { channelMessage, EAT_STATE_CHANNEL, type EatStateRequest } from './eat-state-channel';

/** 이 모듈이 쓰는 크롬 runtime의 최소 모양이다. 시험에서 가짜를 넣을 수 있게 전역 대신 인자로 받는다. */
export interface ContentRuntimeHost {
  readonly runtime: {
    sendMessage(message: { type: typeof EAT_PAGE_CHANGED }): Promise<unknown>;
    onMessage: {
      addListener(listener: (message: unknown, sender: unknown, sendResponse: (reading: EatPageReading) => void) => boolean | undefined): void;
    };
  };
}

/**
 * 페이지 쪽 첫 답을 이만큼 기다린다. 그 전에 패널이 물으면 첫 답이 오거나 시간이 지날 때 답한다 — 빈 읽기로 바로 답하면 로그인한
 * 사용자에게 "eaT 로그인 안 됨"이 잠깐 비친다.
 */
const FIRST_STATE_WAIT_MS = 1500;

/**
 * 바뀜 알림은 패널이 닫혀 있으면 받는 곳이 없어 실패하는데, 그것은 오류가 아니다. 돌려준 함수로 연결을 끊는다.
 */
export function linkEatPageToPanel(host: ContentRuntimeHost, window: Window): () => void {
  let latest: EatPageReading = readingFromState(EMPTY_EAT_PAGE_STATE);
  let heard = false;
  const waiting: ((reading: EatPageReading) => void)[] = [];
  const settle = () => {
    heard = true;
    for (const respond of waiting.splice(0)) respond(latest);
  };

  const onMessage = (event: MessageEvent) => {
    const message = channelMessage(event, window);
    if (message?.kind !== 'state') return;
    const state = parseEatPageState(message.state);
    if (state === null) return;
    const next = readingFromState(state);
    const changed = !sameReading(latest, next);
    latest = next;
    if (!heard) settle();
    if (changed) host.runtime.sendMessage({ type: EAT_PAGE_CHANGED }).catch(() => undefined);
  };
  window.addEventListener('message', onMessage);
  const fallback = window.setTimeout(settle, FIRST_STATE_WAIT_MS);

  host.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (typeof message !== 'object' || message === null || (message as { type?: unknown }).type !== READ_EAT_PAGE) return undefined;
    if (heard) {
      sendResponse(latest);
      return undefined;
    }
    waiting.push(sendResponse);
    // 답을 나중에 보낸다고 크롬에 알린다.
    return true;
  });

  const request: EatStateRequest = { channel: EAT_STATE_CHANNEL, kind: 'request' };
  window.postMessage(request, window.location.origin);
  return () => {
    window.removeEventListener('message', onMessage);
    window.clearTimeout(fallback);
  };
}
