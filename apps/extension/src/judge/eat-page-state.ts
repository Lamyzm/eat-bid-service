/**
 * @module 책임: eaT 페이지 쪽 스크립트가 꺼내 넘기는 상태 값의 모양, 받을 때의 확인, 폼 주소로 화면 종류를 가르는 규칙을 소유한다. 계약 패키지를 부르지 않는다 —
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
 * - `submittedAmount`: 상세 화면 데이터의 그 업체 입찰금액(`ds_eftInfo.EFT_ALL_AMT`). eaT가 가진 투찰 값이며 안 넣었으면 비어 있다.
 * - `baseAmount`: 상세 화면 데이터의 기초가격(`ds_info.BGNG_PRC`). eaT 투찰률 표시의 분모다.
 * - `amountField`: 입찰 화면 입찰금액 칸이 있는지와 쓸 수 있는지(`editable`·`locked`). 칸을 못 찾으면 null이다.
 * - `amountValue`·`amountText`: 그 칸의 Nexacro 값과 화면 글자. eaT가 투찰 때 쓰는 것은 앞의 것이다.
 * - `bidRateText`: 칸 옆 투찰률 표시 글자.
 * - `unitPriceShown`: 단가계약 입찰단가 묶음이 보이는지(Y/N). 총액계약이면 숨어 있다.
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
  readonly submittedAmount: string | null;
  readonly baseAmount: string | null;
  readonly amountField: string | null;
  readonly amountValue: string | null;
  readonly amountText: string | null;
  readonly bidRateText: string | null;
  readonly unitPriceShown: string | null;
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
  submittedAmount: null,
  baseAmount: null,
  amountField: null,
  amountValue: null,
  amountText: null,
  bidRateText: null,
  unitPriceShown: null,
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

/**
 * 공고 상세 화면의 종류다. 금액 칸과 입찰 단추는 내공고현황에서 연 상세(`bid`)에만 있다. 전체공고현황에서 연 상세(`view-only`)는
 * 같은 공고를 보여 주지만 넣을 수 없는 화면이다.
 */
export type EatScreen = 'bid' | 'view-only';

/**
 * 폼 주소의 마지막 이름으로 화면을 가른다. MDI 창 이름(`win<메뉴 번호>`)은 여는 메뉴마다 달라 쓰지 않는다. 모르는 폼은 상세가 아닌 것으로
 * 보고 그 화면의 값을 읽지 않는다 — 다른 화면의 같은 이름 칸을 공고번호로 믿지 않기 위해서다.
 */
const SCREEN_FORMS: Readonly<Record<string, EatScreen>> = Object.freeze({
  'EPTM300M02.xfdl': 'bid',
  'EPTM301M02.xfdl': 'view-only',
});

export function screenOf(screenUrl: string | null): EatScreen | null {
  if (screenUrl === null) return null;
  const form = screenUrl.split(/[/:]/u).at(-1) ?? '';
  return SCREEN_FORMS[form] ?? null;
}
