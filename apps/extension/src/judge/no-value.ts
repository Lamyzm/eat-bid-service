/**
 * @module 책임: 이 공고에 eatbid 값이 없는 까닭을 상태 사전의 표지 하나로 옮기는 규칙을 소유한다. 열린 공고는 까닭마다 나누고, 마감된
 * 공고는 기다려도 값이 오지 않으므로 까닭과 상관없이 한 말로 부른다.
 */
import type { PanelNoticeReplayedEatbidWire } from '@eatbid/contracts/api/v1/me';
import { CUSTOMER_STATES } from '@eatbid/state-words';

export type NoValueReason = Extract<PanelNoticeReplayedEatbidWire, { state: 'none' }>['reason'];

/** 마감 전에 기다리면 오는 값과 내지 않는 값이다. 계약에 까닭이 늘면 여기서 타입 오류가 난다 — 모르는 까닭을 `내지 않는 공고`로 읽지 않는다. */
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

/** 마감·개찰된 공고의 표지다. `아직 계산 전이에요`는 기다리면 값이 온다는 말이라 여기서는 쓰지 않는다. */
export const CLOSED_NO_VALUE_CODE = 'value.not-offered';
export const CLOSED_NO_VALUE_TITLE = CUSTOMER_STATES[CLOSED_NO_VALUE_CODE].title as string;
