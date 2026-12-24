/**
 * @module 책임: 사용자가 패널의 금액 넣기를 눌렀을 때 eaT 입찰 화면의 입찰금액 칸 하나에 금액을 넣는 일을 소유한다(ADR 0077). 이
 * 파일은 eaT 페이지 쪽(MAIN world)에서 돈다. 확장이 eaT 화면을 바꾸는 곳은 이 파일 하나다.
 *
 * 넣는 길: 칸 컴포넌트에 `setFocus()`·`set_value()`(eaT 화면 코드도 이 칸에 쓰는 Nexacro 컴포넌트 API)를 부르고, 사용자가 숫자를 쳤을
 * 때처럼 칸에 숫자 키 `keyup`을 보낸다. eaT는 이 칸의 onkeyup에서만 칸 옆 투찰률 표시를 고치므로, 키 이벤트가 있어야 사장님이 늘 보던
 * %가 새 금액으로 바뀐다. eaT 폼 함수(투찰률 계산 등)는 직접 부르지 않는다. Enter·스페이스처럼 단추를 누를 수 있는 키는 보내지 않는다.
 *
 * 넣었는지는 여기서 판정하지 않는다. 칸을 다시 읽어 우리 값과 같은지 패널이 본다(조건 4) — 진짜 eaT에서 이 길이 먹히지 않으면 패널이
 * "eatbid 값과 다르게 넣음"을 보인다.
 */
import type { FillReply } from '../judge/eat-page-messages';
import { screenOf } from '../judge/eat-page-state';
import { activeScreen, amountParts, property, readNexacroState, type NexacroHost } from './read-nexacro';

/** 패널이 보낸 넣기 부탁이다. 금액은 쉼표 없는 원 단위 숫자 글자다. */
export interface FillOrder {
  readonly bidNo: string;
  readonly amount: string;
}

/** 이 모듈이 쓰는 페이지 창의 모양이다. 키 이벤트는 페이지의 생성자로 만든다. */
export interface FillHost extends NexacroHost {
  readonly KeyboardEvent: typeof KeyboardEvent;
}

/** 열다섯 자리면 천조 원이다. Nexacro 숫자 칸이 정확히 담는 범위 안에서만 넣는다. */
const AMOUNT = /^[1-9][0-9]{0,14}$/u;

function refused(reason: string): FillReply {
  return { outcome: 'refused', reason };
}

/**
 * 넣기 직전에 그 순간의 화면으로 다시 맞춘다. 패널이 단추를 켠 뒤 사용자가 다른 공고로 옮겼을 수 있다. 하나라도 어긋나면 아무것도
 * 바꾸지 않는다.
 */
function check(host: FillHost, order: FillOrder): FillReply | null {
  const state = readNexacroState(host);
  if (!AMOUNT.test(order.amount)) return refused('bad-amount');
  if (screenOf(state.screenUrl) !== 'bid') return refused('not-bid-screen');
  if (state.bidNumber?.trim() !== order.bidNo) return refused('other-bid');
  if (state.bidAbleYn?.trim() !== 'Y') return refused('not-able');
  if (state.unitPriceShown !== 'N') return refused('unit-price');
  if (state.amountField === null) return refused('no-field');
  if (state.amountField !== 'editable') return refused('locked');
  return null;
}

export function fillAmount(host: FillHost, order: FillOrder): FillReply {
  try {
    const refusal = check(host, order);
    if (refusal !== null) return refusal;
    const parts = amountParts(host, activeScreen(host));
    const setFocus = property(parts.amount, 'setFocus');
    const setValue = property(parts.amount, 'set_value');
    if (typeof setValue !== 'function') return refused('no-field');
    // 포커스를 먼저 칸에 둔다. Nexacro는 키 이벤트를 포커스를 가진 컴포넌트로 보낸다.
    if (typeof setFocus === 'function') setFocus.call(parts.amount);
    setValue.call(parts.amount, Number(order.amount));
    const target = parts.input;
    if (typeof target === 'object' && target !== null && typeof (target as EventTarget).dispatchEvent === 'function') {
      const digit = order.amount.at(-1) ?? '0';
      (target as EventTarget).dispatchEvent(new host.KeyboardEvent('keyup', { key: digit, code: `Digit${digit}`, bubbles: true }));
    }
    return { outcome: 'done' };
  } catch {
    // 칸에 값을 쓴 뒤에 난 오류일 수 있어 거절이라고 하지 않는다. 패널이 칸을 다시 읽어 정한다.
    return { outcome: 'unknown', reason: 'failed' };
  }
}
