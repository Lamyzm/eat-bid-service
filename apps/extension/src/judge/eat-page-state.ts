/**
 * @module 책임: eaT 페이지 쪽 스크립트가 꺼내 넘기는 상태 값의 모양과 그 값을 받을 때의 확인을 소유한다. 계약 패키지를 부르지 않는다 —
 * 이 모양은 eaT 페이지 안(MAIN world)에도 실려 들어가므로 그 코드를 작게 둔다. 해석은 eat-page가 한다.
 */

/**
 * eaT 페이지에서 꺼낸 값 그대로다. 그 값이 없으면 null이다. 해석은 eat-page가 한다 — 페이지 쪽 코드는 꺼내기만 한다.
 *
 * - `screenUrl`: 지금 앞에 있는 업무 화면의 폼 주소(예: `ep::tm/EPTM300M02.xfdl`).
 * - `bidNumber`: 상세 화면 공고번호 칸의 값.
 * - `signedInFirmCode`·`signedInFirmName`: 앱 전역 로그인 정보의 eaT 업체 코드와 이름. 사업자번호는 여기에 없다.
 * - `detailFirmName`·`businessNumber`: 상세 화면 데이터의 로그인 업체 이름과 사업자번호.
 * - `bidAbleYn`·`bidLimitReason`: 상세 화면 데이터의 넣을 수 있음(Y/N)과 사유 글.
 */
export interface EatPageState {
  readonly screenUrl: string | null;
  readonly bidNumber: string | null;
  readonly signedInFirmCode: string | null;
  readonly signedInFirmName: string | null;
  readonly detailFirmName: string | null;
  readonly businessNumber: string | null;
  readonly bidAbleYn: string | null;
  readonly bidLimitReason: string | null;
}

export const EMPTY_EAT_PAGE_STATE: EatPageState = Object.freeze({
  screenUrl: null,
  bidNumber: null,
  signedInFirmCode: null,
  signedInFirmName: null,
  detailFirmName: null,
  businessNumber: null,
  bidAbleYn: null,
  bidLimitReason: null,
});

const STATE_KEYS = Object.keys(EMPTY_EAT_PAGE_STATE) as readonly (keyof EatPageState)[];

/**
 * 다른 실행 맥락(eaT 페이지 쪽 스크립트)에서 건너온 상태 값을 확인한다. 모든 칸이 문자열이거나 null이어야 한다 — 꼴이 어긋나면
 * 받지 않는다.
 */
export function parseEatPageState(value: unknown): EatPageState | null {
  if (typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;
  const state: Record<string, string | null> = {};
  for (const key of STATE_KEYS) {
    const field = record[key];
    if (field !== null && typeof field !== 'string') return null;
    state[key] = field;
  }
  return state as unknown as EatPageState;
}
