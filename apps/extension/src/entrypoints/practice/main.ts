/**
 * @module 책임: 연습 화면(가짜 eaT)의 상태 하나를 주소 값에서 정해 화면 DOM과 가짜 Nexacro 전역(`nexacro.getApplication()`)을 함께
 * 맞추고, 입찰 단추가 눌린 횟수를 세어 확장 시험이 여러 eaT 상태를 흉내 내게 한다.
 *
 * 가짜 Nexacro는 2026-12-06 로그인 eaT에서 확장이 읽는 자리만 흉내 낸다(eat-adapter/read-nexacro.ts의 자리 표). 값은 모두 가짜다.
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
}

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
};

const byTestId = <T extends HTMLElement>(id: string) => document.querySelector<T>(`[data-testid="${id}"]`);
const bidNumberInput = byTestId<HTMLInputElement>('fake-bid-number');
const bidButton = byTestId<HTMLButtonElement>('fake-bid-button');

const presses = { count: 0 };
Object.defineProperty(window, 'fakeEatBidButtonPresses', { get: () => presses.count });
bidButton?.addEventListener('click', () => {
  presses.count += 1;
});

/** 가짜 Dataset이다. 행이 없으면 getColumn이 undefined를 준다(Nexacro처럼). */
function dataset(row: () => Record<string, string> | null) {
  return {
    getRowCount: () => (row() === null ? 0 : 1),
    getColumn: (index: number, column: string) => (index === 0 ? row()?.[column] : undefined),
  };
}

const digits = () => state.brno?.replaceAll('-', '') ?? null;
const onDetail = () => state.screen !== 'list';

const screenForm = {
  div_main: {
    form: {
      div_baseInfo1: {
        form: { div_sub1: { form: { edt_elctrnBidNo: { get value() { return bidNumberInput?.value ?? ''; } } } } },
      },
    },
  },
  ds_brNo: dataset(() => (onDetail() && state.firm !== null && digits() !== null
    ? { CNPT_NM: state.firm, CNPT_CD: (digits() ?? '').slice(-6), BRNO: digits() ?? '', CRNO: '0000000000000' }
    : null)),
  ds_eftInfo: dataset(() => (onDetail() && state.firm !== null
    ? { BID_ABLE_YN: state.able, BID_LIMIT_RES: state.able === 'Y' ? '' : state.reason, EFT_STAT_CD: '000' }
    : null)),
};
const activeFrame = { form: { div_work: { get url() { return FORM_URLS[state.screen]; }, form: screenForm } } };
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
  byTestId('fake-amount-row')!.hidden = state.screen !== 'bid';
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

render();
