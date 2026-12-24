/**
 * @module 책임: 이 공고에 eatbid 값이 없는 까닭을 상태 사전의 표지 하나로 옮기는 규칙을 소유한다. 열린 공고, 이미 넣은 공고, 마감된 공고가 같은
 * 까닭을 같은 말로 부른다.
 */
import type { PanelNoticeReplayedEatbidWire } from '@eatbid/contracts/api/v1/me';
import { CUSTOMER_STATES } from '@eatbid/state-words';

export type NoValueReason = Extract<PanelNoticeReplayedEatbidWire, { state: 'none' }>['reason'];

/** 기다리면 오는 값과 내지 않는 값이다. 계약에 까닭이 늘면 여기서 타입 오류가 난다 — 모르는 까닭을 `내지 않는 공고`로 읽지 않는다. */
const CODES = {
  'not-computed': 'value.not-yet',
  'not-offered': 'value.not-offered',
  'floor-rate-excluded': 'value.not-offered',
} as const satisfies Record<NoValueReason, string>;

export function noValueCode(reason: NoValueReason): (typeof CODES)[NoValueReason] {
  return CODES[reason];
}

export function noValueTitle(reason: NoValueReason): string {
  return CUSTOMER_STATES[noValueCode(reason)].title as string;
}
