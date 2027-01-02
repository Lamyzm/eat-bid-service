/**
 * @module 책임: 이 공고에 eatbid 값이 없는 까닭을 상태 사전의 표지 하나로 옮기는 규칙을 소유한다. 열린 공고는 까닭마다 나누고, 마감된
 * 공고는 기다려도 값이 오지 않으므로 까닭과 상관없이 한 말로 부른다.
 */
import type { PanelNoticeReplayedEatbidWire } from '@eatbid/contracts/api/v1/me';
import type { Temporal } from '@eatbid/domain';
import { CUSTOMER_STATES, customerStateCopy, FLOOR_88_NO_VALUE, NO_VALUE_WORD } from '@eatbid/state-words';

import type { NoValueState } from './panel-body';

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

/** 하한율 88% 공고인지다. 이 하한율에는 값을 내지 않는다. 모르는 하한율은 아니라고 본다. */
export function isFloor88(floorRate: string | null): boolean {
  return floorRate !== null && Number(floorRate) === 88;
}

/**
 * 값을 내지 않는 공고의 까닭 한 줄이다. 하한율 88% 공고에는 값을 내지 않는다고 정해 두었으므로 그 까닭을 그대로 말한다. 다른 하한율이나 모르는 하한율에는
 * 사전 제목만 쓴다 — 확인하지 않은 까닭을 지어내지 않는다(AGENTS 3).
 */
export function notOfferedText(floorRate: string | null): string {
  return isFloor88(floorRate) ? FLOOR_88_NO_VALUE : CUSTOMER_STATES['value.not-offered'].title as string;
}

/** 넣은 값 옆의 추천 자리에 적는 까닭이다. */
export function noValueReasonText(reason: NoValueReason, floorRate: string | null): string {
  return noValueCode(reason) === 'value.not-yet' ? CUSTOMER_STATES['value.not-yet'].title as string : notOfferedText(floorRate);
}

/** 이용권이 없거나 끝나서 값이 없는 것이다. 공고가 아니라 계정의 까닭이라 할 일이 다르다. */
export const lacksPass = ({ code }: NoValueState): boolean => code === 'value.pass-waiting' || code === 'value.pass-ended';

/** 큰 숫자 자리의 짧은 말과 그 아래 한 줄이다. */
export interface NoValueWords {
  readonly word: string;
  readonly line: string | null;
}

export function noValueWords(state: NoValueState, today: Temporal.PlainDate): NoValueWords {
  switch (state.code) {
    case 'value.not-yet': return { word: CUSTOMER_STATES['value.not-yet'].label as string, line: null };
    case 'value.not-offered': return { word: NO_VALUE_WORD, line: notOfferedText(state.floorRate) };
    case 'value.pass-waiting': return { word: customerStateCopy('value.pass-waiting').title, line: null };
    case 'value.pass-ended': {
      const copy = customerStateCopy('value.pass-ended', { expiresOn: state.expiresOn, today });
      return { word: copy.title, line: copy.detail[0] ?? null };
    }
  }
}

/** 마감·개찰된 공고의 표지다. `아직 계산 전이에요`는 기다리면 값이 온다는 말이라 여기서는 쓰지 않는다. */
export const CLOSED_NO_VALUE_CODE = 'value.not-offered';
