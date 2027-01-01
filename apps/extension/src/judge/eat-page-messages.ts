/**
 * @module 책임: eaT 탭의 content script가 사이드 패널·background와 주고받는 메시지 이름과 넣기 답의 모양을 소유한다. 세 칸(eat-adapter, panel,
 * background)이 모두 judge만 부를 수 있어 이름을 여기 한 곳에 둔다.
 */

/** 패널이 지금 탭의 eaT 읽기를 묻는다. 답은 `EatPageReading`이다. */
export const READ_EAT_PAGE = 'eatbid:read-eat-page';

/** content script가 eaT 화면의 읽기가 바뀌었다고 알린다. 패널은 다시 묻는다 — 알림에 값을 싣지 않아 늦게 온 알림이 새 값을 덮지 않는다. */
export const EAT_PAGE_CHANGED = 'eatbid:eat-page-changed';

/**
 * content script가 같은 공고·같은 업체인 채 금액 칸 쪽만 바뀌었다고 알린다. 패널은 Server에 다시 묻지 않고 읽기만 다시 해 그린다 —
 * 사용자가 칸에 칠 때마다 값을 다시 물으면 값 표시 장부가 부풀어 오른다.
 */
export const EAT_AMOUNT_CHANGED = 'eatbid:eat-amount-changed';

/**
 * 패널이 금액 넣기를 부탁한다(사용자가 단추를 눌렀을 때만, ADR 0077 조건 1). `bidNo`는 값의 공고번호다 — 페이지 쪽이 그 순간 열린
 * 공고번호와 다시 맞춘다. 답은 `FillReply`다.
 */
export const FILL_EAT_AMOUNT = 'eatbid:fill-eat-amount';

/** content script가 이 창에서 패널을 열 수 있는지 background에 묻는다. 답은 참·거짓이고, 참일 때만 `eatbid 열기` 단추를 그린다. */
export const ASK_PANEL_DOOR = 'eatbid:ask-panel-door';

/** 사용자가 eaT 화면의 `eatbid 열기` 단추를 눌렀다고 background에 알린다. 답은 패널을 열었는지다. */
export const OPEN_PANEL = 'eatbid:open-panel';

/**
 * 패널이 보고 있는 eaT 탭에 이어 두는 통로의 이름이다. 통로로 값을 보내지 않는다. 통로가 이어져 있는 동안이 패널이 열려 있는 동안이고, 패널이
 * 닫히면 크롬이 통로를 끊는다.
 */
export const PANEL_PRESENCE = 'eatbid:panel-presence';

/**
 * 넣기 부탁의 답이다. `reason`은 기록용이다. 값이 우리 것과 같게 들어갔는지는 이 답이 아니라 칸을 다시 읽어 판정한다(조건 4).
 * - `done`: 칸에 넣는 일을 끝냈다.
 * - `refused`: 넣기 직전 확인에서 걸려 칸을 건드리지 않았다.
 * - `unknown`: 넣는 도중 오류가 났거나 답이 오지 않아 들어갔는지 모른다. 거절로 뭉치면 들어간 금액을 못 넣었다고 보이게 된다.
 */
export type FillReply =
  | { readonly outcome: 'done' }
  | { readonly outcome: 'refused'; readonly reason: string }
  | { readonly outcome: 'unknown'; readonly reason: string };

export type FillOutcome = FillReply['outcome'];

/** 다른 실행 맥락에서 건너온 넣기 답을 읽는다. 답이 없거나 모르는 꼴이면 들어갔는지 모르는 것이다. */
export function fillOutcomeOf(reply: unknown): FillOutcome {
  const outcome = typeof reply === 'object' && reply !== null ? (reply as { outcome?: unknown }).outcome : undefined;
  return outcome === 'done' || outcome === 'refused' ? outcome : 'unknown';
}
