/**
 * @module 책임: eaT 탭의 content script가 사이드 패널과 주고받는 두 메시지(읽기 요청에 답하기, 읽기가 바뀌었다고 알리기)를 소유한다.
 *
 * 이 칸은 읽기만 한다. eaT에 값을 넣거나 단추를 누르는 메시지는 여기 없다(ADR 0077, 넣기는 #271).
 */
import type { EatPageReading } from '../judge/eat-page';
import { EAT_PAGE_CHANGED, READ_EAT_PAGE } from '../judge/eat-page-messages';
import { readEatPage } from './read-page';
import { watchEatPage } from './watch-page';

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
 * 읽기는 패널이 물을 때 그 순간의 DOM으로 답한다(저장해 둔 값을 주면 감시가 놓친 바뀜이 남는다). 바뀜 알림은 패널이 닫혀 있으면 받는
 * 곳이 없어 실패하는데, 그것은 오류가 아니다.
 */
export function linkEatPageToPanel(host: ContentRuntimeHost, document: Document): () => void {
  host.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (typeof message !== 'object' || message === null || (message as { type?: unknown }).type !== READ_EAT_PAGE) return undefined;
    sendResponse(readEatPage(document));
    return undefined;
  });
  return watchEatPage(document, () => {
    host.runtime.sendMessage({ type: EAT_PAGE_CHANGED }).catch(() => undefined);
  });
}
