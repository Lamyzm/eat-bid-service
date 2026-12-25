/**
 * @module 책임: 연습 화면(가짜 eaT)의 상태 하나를 주소 값에서 정해 화면 DOM과 가짜 Nexacro 전역(`nexacro.getApplication()`)을 함께
 * 맞추고, 입찰금액 칸의 MaskEdit·투찰률 표시와 eaT의 창 규칙·로그인 순서를 흉내 내며, 입찰 단추가 눌린 횟수를 세어 확장 시험이 여러 eaT
 * 상태를 흉내 내게 한다.
 *
 * 가짜 Nexacro는 2026-12-06 로그인 eaT에서 확장이 읽고 쓰는 자리만 흉내 낸다(eat-adapter/read-nexacro.ts의 자리 표). 창을 여는 규칙과 첫
 * 화면이 뜨는 순서는 2026-12-25 eaT 공개 화면 코드와 실측을 따른다(eat-adapter/open-notice.ts). 값은 모두 가짜다.
 * 한 파일인 까닭: 확장 칸 경계 검사가 연습 화면 진입점의 import를 같은 폴더의 파일까지 막는다.
 */

// 확장 페이지는 MV3 CSP가 inline script를 막아 이 파일로 둔다. 연습 화면은 어느 칸도 부르지 않는다.

/**
 * 앞 창 화면이다. `bid`는 내공고현황에서 연 상세, `view`는 전체공고현황에서 연 상세, `list`는 목록, `public`은 로그인하지 않은 사람에게
 * 보이는 상세다. `home`은 열린 창이 없는 첫 화면이다.
 */
type FakeScreen = 'bid' | 'view' | 'list' | 'public' | 'home';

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

const FORM_URLS: Record<FakeScreen, string | undefined> = {
  bid: 'ep::tm/EPTM300M02.xfdl',
  view: 'ep::tm/EPTM301M02.xfdl',
  list: 'ep::tm/EPTM300M01.xfdl',
  public: 'ep::tm/EPTM600M02.xfdl',
  home: undefined,
};
/** 공고 상세를 여는 eaT 메뉴다. 앞의 것은 로그인해야 메뉴에 있고, 뒤의 것은 누구에게나 있다. */
const BID_MENU = '2310200';
const PUBLIC_MENU = '8061000';
/**
 * 화면마다의 eaT 메뉴 번호다. 창 이름이 `win` + 메뉴 번호라, 지금 열린 창은 언제나 `state.screen`에서 이 표로 얻는다. 전체공고현황에서 연
 * 상세(`2310700`)는 내공고 상세와 다른 창이다. 목록 번호만 지어낸 값이다.
 */
const MENU_OF: Readonly<Record<FakeScreen, string | null>> = { bid: BID_MENU, view: '2310700', public: PUBLIC_MENU, list: '9000001', home: null };
/** eaT의 공고 id로 찾는 가짜 공고다. 여기 없는 id는 상세 화면이 떠도 내용이 없다. */
const NOTICES: Readonly<Record<string, string>> = { '900000000001': 'E261204-702470-0', '900000000002': 'E261204-702471-0' };
/** 위 표에 없는 공고번호로 띄운 화면의 공고 id다. 어느 가짜 공고와도 같지 않다. */
const UNLISTED_NOTICE_ID = '5709999';
const noticeIdOf = (bidNo: string) => Object.keys(NOTICES).find((id) => NOTICES[id] === bidNo) ?? UNLISTED_NOTICE_ID;

const params = new URLSearchParams(location.search);
const pick = (name: string, fallback: string): string | null => {
  const value = params.get(name) ?? fallback;
  return value === 'none' ? null : value;
};
const screenParam = params.get('screen');
/** eaT 첫 화면 주소다. 이 주소만 진짜처럼 차례로 뜨고, 로그인 단추와 창 목록을 보인다. */
const startPage = location.pathname === '/eat/start';
const state: FakeEatState = {
  screen: startPage ? 'home' : screenParam === 'view' || screenParam === 'list' ? screenParam : 'bid',
  bidNo: startPage ? '' : pick('bidNo', 'E000000-000001-0') ?? '',
  firm: startPage ? null : pick('firm', '연습 업체'),
  brno: startPage ? null : pick('brno', '900-00-00016'),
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
const onDetail = () => state.screen !== 'list' && state.screen !== 'home';
/** 상세 화면이 내용을 받은 뒤다. 진짜는 아래 데이터 셋을 한 번에 받는다. */
const detailLoaded = () => onDetail() && !eat.loading;
/** 업체에게만 오는 데이터가 있는 상세다. 로그인하지 않은 사람에게 보이는 상세에는 없다. */
const firmDetailLoaded = () => detailLoaded() && state.screen !== 'public' && state.firm !== null;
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
  ds_brNo: dataset(() => (firmDetailLoaded() && digits() !== null
    ? { CNPT_NM: state.firm, CNPT_CD: (digits() ?? '').slice(-6), BRNO: digits() ?? '', CRNO: '0000000000000' }
    : null)),
  ds_eftInfo: dataset(() => (firmDetailLoaded()
    ? { BID_ABLE_YN: state.able, BID_LIMIT_RES: state.able === 'Y' ? '' : state.reason, EFT_STAT_CD: '000', EFT_ALL_AMT: decimalColumn(state.submitted) }
    : null)),
  ds_info: dataset(() => (detailLoaded() ? { BGNG_PRC: decimalColumn(state.base), ELCTRN_BID_ID: eat.noticeId } : null)),
};

interface OpenArguments { elctrnBidId: string; sMenuId?: string }
/**
 * eaT의 창과 프레임이다. 창은 메뉴마다 하나이고, 이미 있는 창을 `reload`로 부르면 내용이 새 공고로 바뀌며 적어 둔 금액이 사라진다. 이 가짜는
 * 창을 한 번에 하나만 가진다(로그인 앞뒤로 메뉴가 달라 둘이 함께 열릴 일이 시험에 없다).
 */
const eat = {
  /** eaT가 뜬 정도다. 로그인하면 두 프레임을 다시 불러 `frames`가 잠시 거짓이 된다. */
  system: !startPage,
  frames: !startPage,
  loginShown: !startPage,
  /** 창을 열 때 받은 공고 id다. 내용이 오기 전에는 공고번호보다 먼저 정해진다. */
  noticeId: noticeIdOf(state.bidNo),
  /** 상세 화면이 내용을 불러오는 중이다. */
  loading: false,
  calls: [] as { menu: string; noticeId: string; reload: boolean }[],
};
const openMenu = () => MENU_OF[state.screen];
const loginMark = () => (eat.frames ? (state.firm === null ? 'N' : 'Y') : undefined);
/** 상세 화면이 내용을 받는 데 걸리는 시간이다. 진짜 eaT처럼 창이 먼저 뜨고 내용이 뒤따른다. */
const DETAIL_LOAD_MS = 300;
/** 로그인 뒤 두 프레임이 다시 뜨는 시간이다. 확장이 때를 보는 간격(1초)보다 길어야 너무 일찍 연 공고가 지워지는 것이 시험에 보인다. */
const FRAME_RELOAD_MS = 1_200;

function openWindow(menu: string, args: OpenArguments) {
  eat.noticeId = args.elctrnBidId;
  eat.loading = true;
  state.screen = menu === BID_MENU ? 'bid' : 'public';
  state.bidNo = '';
  amountEdit.set_value(0);
  bidRateLabel.set_text();
  for (const agreement of document.querySelectorAll<HTMLInputElement>('[data-testid^="fake-agree-"]')) agreement.checked = false;
  render();
  setTimeout(() => {
    if (openMenu() !== menu || eat.noticeId !== args.elctrnBidId) return;
    const found = NOTICES[args.elctrnBidId];
    if (found === undefined) return;
    eat.loading = false;
    state.bidNo = found;
    render();
  }, DETAIL_LOAD_MS);
}

/**
 * eaT가 목록에서 상세를 열 때 쓰는 함수의 흉내다. 메뉴가 없으면 진짜처럼 `AuthError`를 돌려주고 아무것도 하지 않는다. 진짜는 첫 줄부터 위
 * 프레임 폼을 `this`로 쓰므로, 다른 것으로 부르면 여기서도 오류가 난다.
 */
function gfn_newMdi(this: unknown, menu: string, args: OpenArguments, reload: boolean): string | undefined {
  if (this !== application.gv_cfTop.form) throw new TypeError('gfn_newMdi는 위 프레임 폼에서 불러야 한다');
  eat.calls.push({ menu, noticeId: args.elctrnBidId, reload });
  if (menu !== PUBLIC_MENU && !(menu === BID_MENU && state.firm !== null)) return 'AuthError';
  if (openMenu() !== menu || reload) openWindow(menu, args);
  else render();
  return undefined;
}

const activeFrame = {
  get name() { return `win${openMenu()}`; },
  get arguments() { return { oArgs: { elctrnBidId: eat.noticeId } }; },
  form: { div_work: { get url() { return FORM_URLS[state.screen]; }, form: screenForm } },
};
const frameSet = {
  getActiveFrame() {
    return openMenu() === null ? undefined : activeFrame;
  },
  get frames() {
    return openMenu() === null ? {} : { [activeFrame.name]: activeFrame };
  },
};
const application = {
  gds_UserInfo: dataset(() => (state.firm === null
    ? null
    : { CNPT_CD: (digits() ?? '000000').slice(-6), CNPT_NM: state.firm, TELNO: '0000000000' })),
  gds_openWin: { getRowCount: () => (openMenu() === null ? 0 : 1), getColumn: () => undefined },
  gv_maxOpenWin: 15,
  gv_fsWork: frameSet,
  get gv_stmId() { return eat.system ? 'NEAT' : undefined; },
  gv_cfTop: { form: { get fv_login() { return loginMark(); }, get gfn_newMdi() { return eat.system ? gfn_newMdi : undefined; } } },
  gv_cfMdi: { form: { get fv_login() { return loginMark(); } } },
  gv_cfHome: { form: { get visible() { return eat.loginShown; } } },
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
  byTestId('fake-home')!.hidden = state.screen !== 'home';
  byTestId('fake-list')!.hidden = state.screen !== 'list';
  byTestId('fake-detail')!.hidden = !onDetail();
  byTestId('fake-view-only-note')!.hidden = state.screen !== 'view';
  // 금액 칸은 내공고현황 상세에만 있다. 마감 공고에도 금액 칸은 그대로 있고 입찰 단추만 없다.
  byTestId('fake-amount-row')!.hidden = state.screen !== 'bid' || state.field === 'none';
  byTestId('fake-unit-price-row')!.hidden = state.screen !== 'bid' || state.contract !== 'unit';
  byTestId('fake-agreements')!.hidden = state.screen !== 'bid' || state.able !== 'Y';
  if (bidButton !== null) bidButton.hidden = !(state.screen === 'bid' && state.able === 'Y');
  if (bidNumberInput !== null) bidNumberInput.value = onDetail() ? state.bidNo : '';
  byTestId('fake-controls')!.hidden = !startPage;
  byTestId('fake-sign-in')!.hidden = state.firm !== null || !eat.loginShown;
  byTestId('fake-sign-out')!.hidden = state.firm === null;
  byTestId('fake-open-from-list')!.hidden = state.firm === null;
  byTestId('fake-close')!.hidden = openMenu() === null;
}

const pause = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));
/** eaT의 로그인 세션이다. 진짜는 서버 쿠키라 새 탭에서도 이어진다. 가짜는 같은 주소의 탭이 함께 보는 저장소로 대신한다. */
const SESSION_KEY = 'fake-eat-session';

/** 로그인이 끝나면 eaT는 위 프레임과 탭 프레임을 다시 부르고, 탭 프레임이 다 뜬 끝에 열린 창을 모두 지운다. 페이지는 새로 불러오지 않는다. */
async function signIn(firm = '해들푸드', brno = '900-00-00016') {
  localStorage.setItem(SESSION_KEY, JSON.stringify({ firm, brno }));
  Object.assign(state, { firm, brno });
  eat.frames = false;
  render();
  await pause(FRAME_RELOAD_MS);
  eat.frames = true;
  state.screen = 'home';
  render();
}

/** 로그아웃하면 eaT는 페이지를 통째로 다시 연다. */
function signOut() {
  localStorage.removeItem(SESSION_KEY);
  location.replace(location.pathname);
}

/**
 * 첫 화면이 뜨는 순서다(2026-12-25 실측). 여는 함수 → 두 프레임 → 세션 확인 → 로그인 화면 또는 이어진 로그인. 로그인 화면은 만들어질 때
 * 보이는 값이었다가 두 프레임이 뜨며 숨고, 이어진 세션이 없다고 확인되면 다시 보인다. 간격은 실측보다 짧게 줄인 값이다.
 */
async function start() {
  const stepMs = 200;
  await pause(stepMs);
  Object.assign(eat, { system: true, loginShown: true });
  await pause(stepMs);
  Object.assign(eat, { frames: true, loginShown: false });
  // 탭 프레임은 처음 뜰 때도 열린 창을 지운다.
  state.screen = 'home';
  await pause(stepMs);
  const saved = localStorage.getItem(SESSION_KEY);
  eat.loginShown = true;
  if (saved === null) return render();
  const session = JSON.parse(saved) as { firm: string; brno: string };
  return signIn(session.firm, session.brno);
}

byTestId('fake-sign-in')?.addEventListener('click', () => void signIn());
byTestId('fake-sign-out')?.addEventListener('click', signOut);
// eaT 목록에서 다른 공고를 여는 일이다. eaT는 이때 늘 `reload`로 부른다.
byTestId('fake-open-from-list')?.addEventListener('click', () => gfn_newMdi.call(application.gv_cfTop.form, BID_MENU, { elctrnBidId: '900000000002' }, true));
byTestId('fake-close')?.addEventListener('click', () => {
  state.screen = 'home';
  render();
});

/** 시험이 주소를 바꾸지 않고 같은 탭의 eaT 상태를 바꿀 때 쓴다(eaT는 한 페이지 안에서 화면을 바꿔 끼운다). */
Object.defineProperty(window, 'fakeEat', {
  value: {
    set(next: Partial<FakeEatState>) {
      Object.assign(state, next);
      if (next.bidNo !== undefined) Object.assign(eat, { noticeId: noticeIdOf(next.bidNo), loading: false });
      render();
    },
    /** 확장과 시험이 부른 창 열기다. 같은 공고가 여러 번 열리지 않는지 센다. */
    get calls() { return eat.calls; },
    signIn,
  },
});

amountEdit.set_value(0);
render();
if (startPage) void start();
