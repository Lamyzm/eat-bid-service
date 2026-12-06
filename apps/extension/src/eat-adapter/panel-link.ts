/**
 * @module 책임: eaT 탭의 확장 쪽 content script(격리 world)가 페이지 쪽 다리에서 받은 상태를 읽기로 바꿔 들고 있다가, 사이드 패널과
 * 주고받는 메시지(읽기 요청에 답하기, 읽기·금액 칸이 바뀌었다고 알리기, 사용자가 누른 금액 넣기를 페이지 쪽에 건네기)를 소유한다.
 *
 * 넣기는 패널의 단추에서만 온다(ADR 0077 조건 1). 이 칸이 스스로 넣기를 시작하는 길은 없다.
 */
import { sameAmount } from '../judge/eat-amount';
import { readingFromState, sameReading, type EatPageReading } from '../judge/eat-page';
import { EAT_AMOUNT_CHANGED, EAT_PAGE_CHANGED, FILL_EAT_AMOUNT, READ_EAT_PAGE, type FillReply } from '../judge/eat-page-messages';
import { EMPTY_EAT_PAGE_STATE, parseEatPageState } from '../judge/eat-page-state';
import { channelMessage, EAT_STATE_CHANNEL, type EatFillRequest, type EatStateRequest } from './eat-state-channel';

type PanelAnswer = EatPageReading | FillReply;

/** 이 모듈이 쓰는 크롬 runtime의 최소 모양이다. 시험에서 가짜를 넣을 수 있게 전역 대신 인자로 받는다. */
export interface ContentRuntimeHost {
  readonly runtime: {
    sendMessage(message: { type: typeof EAT_PAGE_CHANGED | typeof EAT_AMOUNT_CHANGED }): Promise<unknown>;
    onMessage: {
      addListener(listener: (message: unknown, sender: unknown, sendResponse: (answer: PanelAnswer) => void) => boolean | undefined): void;
    };
  };
}

/**
 * 페이지 쪽 첫 답을 이만큼 기다린다. 그 전에 패널이 물으면 첫 답이 오거나 시간이 지날 때 답한다 — 빈 읽기로 바로 답하면 로그인한
 * 사용자에게 "eaT 로그인 안 됨"이 잠깐 비친다.
 */
const FIRST_STATE_WAIT_MS = 1500;
/** 넣기 답을 이만큼 기다린다. 답이 없으면 넣지 못한 것으로 답한다 — 칸을 다시 읽는 판정은 그대로 패널이 한다. */
const FILL_WAIT_MS = 3000;
const AMOUNT = /^[0-9]+$/u;

function fillMessage(message: unknown): { readonly bidNo: string; readonly amount: string } | null {
  if (typeof message !== 'object' || message === null) return null;
  const candidate = message as { type?: unknown; bidNo?: unknown; amount?: unknown };
  if (candidate.type !== FILL_EAT_AMOUNT || typeof candidate.bidNo !== 'string' || typeof candidate.amount !== 'string') return null;
  return AMOUNT.test(candidate.amount) ? { bidNo: candidate.bidNo, amount: candidate.amount } : null;
}

/**
 * 바뀜 알림은 패널이 닫혀 있으면 받는 곳이 없어 실패하는데, 그것은 오류가 아니다. 돌려준 함수로 연결을 끊는다.
 */
export function linkEatPageToPanel(host: ContentRuntimeHost, window: Window): () => void {
  let latest: EatPageReading = readingFromState(EMPTY_EAT_PAGE_STATE);
  let heard = false;
  let fills = 0;
  const waiting: ((reading: EatPageReading) => void)[] = [];
  const pendingFills = new Map<string, (reply: FillReply) => void>();
  const settle = () => {
    heard = true;
    for (const respond of waiting.splice(0)) respond(latest);
  };
  const notify = (type: typeof EAT_PAGE_CHANGED | typeof EAT_AMOUNT_CHANGED) => {
    host.runtime.sendMessage({ type }).catch(() => undefined);
  };

  const onMessage = (event: MessageEvent) => {
    const message = channelMessage(event, window);
    if (message?.kind === 'fill-result' && typeof message.id === 'string') {
      const reply = message.reply as FillReply | undefined;
      pendingFills.get(message.id)?.(reply?.outcome === 'done' ? { outcome: 'done' } : { outcome: 'refused', reason: 'page' });
      pendingFills.delete(message.id);
      return;
    }
    if (message?.kind !== 'state') return;
    const state = parseEatPageState(message.state);
    if (state === null) return;
    const next = readingFromState(state);
    const identityChanged = !sameReading(latest, next);
    const amountMoved = !sameAmount(latest.amount, next.amount);
    latest = next;
    if (!heard) settle();
    if (identityChanged) notify(EAT_PAGE_CHANGED);
    else if (amountMoved) notify(EAT_AMOUNT_CHANGED);
  };
  window.addEventListener('message', onMessage);
  const fallback = window.setTimeout(settle, FIRST_STATE_WAIT_MS);

  const requestFill = (order: { readonly bidNo: string; readonly amount: string }, respond: (reply: FillReply) => void) => {
    fills += 1;
    const id = `fill-${fills}`;
    const timer = window.setTimeout(() => {
      pendingFills.delete(id);
      respond({ outcome: 'refused', reason: 'timeout' });
    }, FILL_WAIT_MS);
    pendingFills.set(id, (reply) => {
      window.clearTimeout(timer);
      respond(reply);
    });
    const request: EatFillRequest = { channel: EAT_STATE_CHANNEL, kind: 'fill', id, ...order };
    window.postMessage(request, window.location.origin);
  };

  host.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    const order = fillMessage(message);
    if (order !== null) {
      requestFill(order, sendResponse);
      return true;
    }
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
