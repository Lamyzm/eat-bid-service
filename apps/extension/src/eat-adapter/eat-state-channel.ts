/**
 * @module 책임: eaT 페이지 쪽 스크립트(MAIN world)와 확장 쪽 content script(격리 world)가 `window.postMessage`로 주고받는 메시지(상태
 * 묻기·알리기, 금액 넣기 부탁·답, 공고 열기 주문·답)의 모양을 소유한다. 두 쪽 모두 eat-adapter 칸이라 이 이름은 칸 밖으로 나가지 않는다.
 */
import type { FillReply } from '../judge/eat-page-messages';
import type { EatPageState } from '../judge/eat-page-state';
import type { EatTabReply, OpenNoticeOrder } from '../judge/open-notice';

/** 같은 창의 다른 postMessage와 섞이지 않게 붙이는 이름이다. */
export const EAT_STATE_CHANNEL = 'eatbid:eat-state';

/** 확장 쪽이 지금 상태를 묻는다. 두 스크립트 중 어느 쪽이 먼저 뜰지 모르므로 확장 쪽이 뜰 때 한 번 묻는다. */
export interface EatStateRequest {
  readonly channel: typeof EAT_STATE_CHANNEL;
  readonly kind: 'request';
}

/** 페이지 쪽이 상태를 알린다. 물을 때와 상태가 바뀔 때 보낸다. */
export interface EatStateNotice {
  readonly channel: typeof EAT_STATE_CHANNEL;
  readonly kind: 'state';
  readonly state: EatPageState;
}

/** 확장 쪽이 사용자가 누른 금액 넣기를 페이지 쪽에 부탁한다. `id`로 답을 짝짓는다. */
export interface EatFillRequest {
  readonly channel: typeof EAT_STATE_CHANNEL;
  readonly kind: 'fill';
  readonly id: string;
  readonly bidNo: string;
  readonly amount: string;
}

/** 페이지 쪽의 넣기 답이다. */
export interface EatFillResult {
  readonly channel: typeof EAT_STATE_CHANNEL;
  readonly kind: 'fill-result';
  readonly id: string;
  readonly reply: FillReply;
}

/** 확장 쪽이 사이트에서 누른 공고 열기 주문을 페이지 쪽에 건넨다. `id`로 답을 짝짓는다. */
export interface EatOpenNoticeRequest {
  readonly channel: typeof EAT_STATE_CHANNEL;
  readonly kind: 'open-notice';
  readonly id: string;
  readonly order: OpenNoticeOrder;
}

/** 페이지 쪽의 공고 열기 답이다. */
export interface EatOpenNoticeResult {
  readonly channel: typeof EAT_STATE_CHANNEL;
  readonly kind: 'open-notice-result';
  readonly id: string;
  readonly reply: EatTabReply;
}

/** 우리 채널 메시지의 칸들이다. 모양 확인은 받는 쪽이 한다. */
export type ChannelMessage = { readonly kind?: unknown } & Readonly<Record<string, unknown>>;

/** 이 창에서 이 창으로 온 우리 메시지만 받는다. 다른 창(iframe 등)이 보낸 것은 버린다. */
export function channelMessage(event: MessageEvent, window: Window): ChannelMessage | null {
  if (event.source !== window || event.origin !== window.location.origin) return null;
  const data: unknown = event.data;
  if (typeof data !== 'object' || data === null || (data as { channel?: unknown }).channel !== EAT_STATE_CHANNEL) return null;
  return data as ChannelMessage;
}
