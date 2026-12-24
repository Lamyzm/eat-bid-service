/**
 * @module 책임: 연습 화면(가짜 eaT)의 상태 하나를 주소 값에서 정해 화면 DOM과 가짜 Nexacro 전역(`nexacro.getApplication()`)을 함께
 * 맞추고, 입찰금액 칸의 MaskEdit·투찰률 표시를 흉내 내며, 입찰 단추가 눌린 횟수를 세어 확장 시험이 여러 eaT 상태를 흉내 내게 한다.
 *
 * 가짜 Nexacro는 2026-12-06 로그인 eaT에서 확장이 읽고 쓰는 자리만 흉내 낸다(eat-adapter/read-nexacro.ts의 자리 표). 값은 모두 가짜다.
 * 시험 fixture라 한 파일이다 — 연습 화면 진입점은 다른 파일을 부를 수 없다(확장 칸 경계 검사).
 */

// 확장 페이지는 MV3 CSP가 inline script를 막아 이 파일로 둔다. 연습 화면은 어느 칸도 부르지 않는다.

/** 앞 창 화면이다. `bid`는 내공고현황에서 연 상세, `view`는 전체공고현황에서 연 상세, `list`는 목록이다. */
type FakeScreen = 'bid' | 'view' | 'list';

interface FakeEatState {
  screen: FakeScreen;
  bidNo: string;
  /** null이면 eaT에 로그인하지 않은 상태다. */
  firm: string | null;
  /** null이면 상세 데이터에 사업자번호 행이 없다. */
  brno: string | null;
  able: 'Y' | 'N';
  reason: string;
  /** 기초가격(`ds_info.BGNG_PRC`)이다. */
  base: string;
  /** `unit`이면 단가계약(단가 묶음이 보인다). */
  contract: 'total' | 'unit';
  /** `none`이면 입찰금액 칸이 없다(칸을 못 찾는 변형). */
  field: 'present' | 'none';
  /** `ignore`면 사람이 친 키(isTrusted)에만 반응한다 — 합성 키가 먹히지 않는 eaT를 흉내 낸다. */
  synthetic: 'accept' | 'ignore';
  /** eaT가 가진 그 업체의 입찰금액(`ds_eftInfo.EFT_ALL_AMT`)이다. null이면 아직 안 넣은 공고다. */
  submitted: string | null;
}

const FRAME_NAME = 'win9000001';
const FORM_URLS: Record<FakeScreen, string> = {
  bid: 'ep::tm/EPTM300M02.xfdl',
  view: 'ep::tm/EPTM301M02.xfdl',
  list: 'ep::tm/EPTM300M01.xfdl',
};

const params = new URLSearchParams(location.search);
const pick = (name: string, fallback: string): string | null => {
  const value = params.get(name) ?? fallback;
  return value === 'none' ? null : value;
};
const screenParam = params.get('screen');
const state: FakeEatState = {
  screen: screenParam === 'view' || screenParam === 'list' ? screenParam : 'bid',
  bidNo: pick('bidNo', 'E000000-000001-0') ?? '',
  firm: pick('firm', '연습 업체'),
  brno: pick('brno', '900-00-00016'),
  able: params.get('able') === 'N' ? 'N' : 'Y',
  reason: params.get('reason') ?? '',
  base: params.get('base') ?? '3960000',
  contract: params.get('contract') === 'unit' ? 'unit' : 'total',
  field: params.get('field') === 'none' ? 'none' : 'present',
  synthetic: params.get('synthetic') === 'ignore' ? 'ignore' : 'accept',
  submitted: params.get('submitted'),
};

const byTestId = <T extends HTMLElement>(id: string) => document.querySelector<T>(`[data-testid="${id}"]`);
const bidNumberInput = byTestId<HTMLInputElement>('fake-bid-number');
const amountInput = byTestId<HTMLInputElement>('fake-amount');
const bidRateNode = byTestId('fake-bid-rate');
const bidButton = byTestId<HTMLButtonElement>('fake-bid-button');

const presses = { count: 0 };
Object.defineProperty(window, 'fakeEatBidButtonPresses', { get: () => presses.count });
bidButton?.addEventListener('click', () => {
  presses.count += 1;
});

/**
 * `nexacro.Decimal`의 흉내다. eaT 응답의 금액 열은 `bigdecimal`이라 진짜 Dataset은 글자나 숫자가 아니라 이 객체를 준다(#1351). 글자로
 * 내주면 확장이 진짜 eaT에서 금액을 못 읽는 것을 시험이 놓친다.
 */
class FakeDecimal {
  readonly #digits: string;

  constructor(digits: string) {
    this.#digits = digits;
  }

  get _type_name() {
    return 'Decimal';
  }

  toString() {
    return this.#digits;
  }

  valueOf() {
    return Number(this.#digits);
  }
}

/** `bigdecimal` 열의 값이다. Nexacro처럼 숫자가 아닌 글자(가린 금액)는 값이 없는 것과 같이 undefined로 버리고, 빈 글자는 그대로 둔다. */
function decimalColumn(text: string | null): FakeDecimal | '' | undefined {
  if (text === null || Number.isNaN(Number(text))) return undefined;
  return text === '' ? '' : new FakeDecimal(text);
}

/** 가짜 Dataset이다. 행이 없으면 getColumn이 undefined를 준다(Nexacro처럼). */
function dataset(row: () => Record<string, string | FakeDecimal | null | undefined> | null) {
  return {
    getRowCount: () => (row() === null ? 0 : 1),
    getColumn: (index: number, column: string) => (index === 0 ? row()?.[column] : undefined),
  };
}

const digits = () => state.brno?.replaceAll('-', '') ?? null;
const onDetail = () => state.screen !== 'list';
const withCommas = (text: string) => text.replace(/\B(?=(\d{3})+(?!\d))/gu, ',');

/** 포커스를 가진 가짜 컴포넌트다. Nexacro처럼 키 이벤트를 이 컴포넌트로 보낸다. */
let focused: unknown = null;

/** 칸 옆 투찰률 표시다. eaT 화면 코드와 같은 식(소수 셋째 자리 버림)으로 고친다. */
const bidRateLabel = {
  text: '',
  set_text(next?: string) {
    this.text = next ?? '';
    if (bidRateNode !== null) bidRateNode.textContent = this.text;
  },
};

/** 입찰금액 칸(MaskEdit)이다. 칸 값(value)과 화면 글자가 따로 있다 — eaT는 투찰 때 칸 값을 쓴다. 처음 값은 0이다. */
const amountEdit = {
  value: '0' as string | null,
  visible: true,
  enable: true,
  readonly: false,
  set_value(next: number | string | null) {
    this.value = next === null ? null : String(next);
    if (amountInput !== null) amountInput.value = this.value === null ? '' : withCommas(this.value);
  },
  setFocus() {
    focused = this;
    amountInput?.focus();
  },
  /** eaT의 onkeyup 처리기처럼 칸 값으로 투찰률 표시를 고친다. */
  onkeyup() {
    const amount = Number((this.value ?? '').replaceAll(',', ''));
    if (!amount) {
      bidRateLabel.set_text();
      return;
    }
    const rate = Math.floor((amount / Number(state.base)) * 100 * 1000) / 1000;
    bidRateLabel.set_text(`(연습 투찰률 : ${rate}%)`);
  },
};

// 사람이 칸에 치면 Nexacro가 칸 값을 따라 고친다. 포커스도 따라온다.
amountInput?.addEventListener('focus', () => {
  focused = amountEdit;
});
amountInput?.addEventListener('blur', () => {
  if (focused === amountEdit) focused = null;
});
amountInput?.addEventListener('input', () => {
  const typed = amountInput.value.replace(/[^0-9]/gu, '');
  amountEdit.value = typed;
});
document.addEventListener('keyup', (event) => {
  if (state.synthetic === 'ignore' && !event.isTrusted) return;
  if (focused === amountEdit) amountEdit.onkeyup();
});

const unitPriceGroup = {
  get visible() {
    return state.contract === 'unit';
  },
};

const sub19 = {
  form: {
    div_sub19BidInfo03: unitPriceGroup,
    div_sub19BidInfo04: {
      form: {
        get mse_eftAllAmt() {
          return state.field === 'present' ? amountEdit : undefined;
        },
        sta_expBidPct: bidRateLabel,
      },
    },
  },
};

const screenForm = {
  div_main: {
    form: {
      div_baseInfo1: {
        form: { div_sub1: { form: { edt_elctrnBidNo: { get value() { return bidNumberInput?.value ?? ''; } } } } },
      },
      div_sub19: sub19,
    },
  },
  ds_brNo: dataset(() => (onDetail() && state.firm !== null && digits() !== null
    ? { CNPT_NM: state.firm, CNPT_CD: (digits() ?? '').slice(-6), BRNO: digits() ?? '', CRNO: '0000000000000' }
    : null)),
  ds_eftInfo: dataset(() => (onDetail() && state.firm !== null
    ? { BID_ABLE_YN: state.able, BID_LIMIT_RES: state.able === 'Y' ? '' : state.reason, EFT_STAT_CD: '000', EFT_ALL_AMT: decimalColumn(state.submitted) }
    : null)),
  ds_info: dataset(() => (onDetail() ? { BGNG_PRC: decimalColumn(state.base) } : null)),
};
const activeFrame = { name: FRAME_NAME, form: { div_work: { get url() { return FORM_URLS[state.screen]; }, form: screenForm } } };
const frameSet = {
  getActiveFrame() {
    return activeFrame;
  },
};
const application = {
  gds_UserInfo: dataset(() => (state.firm === null
    ? null
    : { CNPT_CD: (digits() ?? '000000').slice(-6), CNPT_NM: state.firm, TELNO: '0000000000' })),
  mainframe: { VFS_MAIN: { HFS_MAIN: { VFS_WORK: { FS_WORK: frameSet } } } },
};
Object.defineProperty(window, 'nexacro', { value: { getApplication: () => application } });

/** 진짜 eaT 머리처럼 업체 이름 앞 두 글자만 보이고 잘린다. 확장은 이 글자를 읽지 않는다. */
function truncatedName(name: string): string {
  return name.length > 2 ? `${name.slice(0, 2)}..` : name;
}

function render() {
  const firmNode = byTestId('fake-login-firm');
  if (firmNode !== null) firmNode.textContent = state.firm === null ? '' : truncatedName(state.firm);
  byTestId('fake-login-head')!.hidden = state.firm === null;
  byTestId('fake-list')!.hidden = state.screen !== 'list';
  byTestId('fake-detail')!.hidden = state.screen === 'list';
  byTestId('fake-view-only-note')!.hidden = state.screen !== 'view';
  // 금액 칸은 내공고현황 상세에만 있다. 마감 공고에도 금액 칸은 그대로 있고 입찰 단추만 없다.
  byTestId('fake-amount-row')!.hidden = state.screen !== 'bid' || state.field === 'none';
  byTestId('fake-unit-price-row')!.hidden = state.screen !== 'bid' || state.contract !== 'unit';
  byTestId('fake-agreements')!.hidden = state.screen !== 'bid' || state.able !== 'Y';
  if (bidButton !== null) bidButton.hidden = !(state.screen === 'bid' && state.able === 'Y');
  if (bidNumberInput !== null) bidNumberInput.value = onDetail() ? state.bidNo : '';
}

/** 시험이 주소를 바꾸지 않고 같은 탭의 eaT 상태를 바꿀 때 쓴다(eaT는 한 페이지 안에서 화면을 바꿔 끼운다). */
Object.defineProperty(window, 'fakeEat', {
  value: {
    set(next: Partial<FakeEatState>) {
      Object.assign(state, next);
      render();
    },
  },
});

amountEdit.set_value(0);
render();
