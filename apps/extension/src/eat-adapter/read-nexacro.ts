/**
 * @module 책임: eaT 페이지의 Nexacro 객체에서 확장이 쓰는 값을 꺼내는 자리 표(앞 화면, 공고번호, 로그인 업체, 판정, 기초가격, 입찰금액
 * 칸)를 소유한다. eaT 화면 구조가 바뀌면 이 파일만 고친다(ADR 0078 결정 3). 이 파일은 eaT 페이지 쪽(MAIN world)에서 돈다.
 *
 * 읽기만 한다. 폼 함수·`set_*`·transaction은 부르지 않고, 값을 읽는 것(`getColumn`·`getRowCount`·`getActiveFrame`, 속성)만 한다 —
 * eaT에 요청을 더 만들지 않고 화면 상태를 바꾸지 않기 위해서다(ADR 0077). 칸에 값을 넣는 일은 fill-amount 하나가 맡는다.
 */
import { EMPTY_EAT_PAGE_STATE, type EatPageState } from '../judge/eat-page-state';

/**
 * 자리 표다(2026-12-06 로그인 eaT 실측, 저장소 밖 `eat-capture/snapshots/screens-logged-in.md`·화면 코드 `EPTM300M02`).
 *
 * - 화면: `mainframe.VFS_MAIN.HFS_MAIN.VFS_WORK.FS_WORK`의 앞 창(`getActiveFrame()`)이 담은 `div_work.url`. 창 이름은 메뉴
 *   번호라 같은 화면도 여는 메뉴마다 달라 화면을 정하는 데 쓰지 않고, 숨은 탭도 DOM에서는 보이는 것으로 나와 DOM으로 가르지 않는다.
 * - 공고번호: 그 화면 `div_main.form.div_baseInfo1.form.div_sub1.form.edt_elctrnBidNo`의 value(글자가 아니라 읽기 전용 입력칸).
 * - 로그인 업체: 앱 전역 `gds_UserInfo`의 `CNPT_CD`·`CNPT_NM`. 사업자번호 열은 없다(`TELNO`가 열 자리라 꼴 검사에 걸리니 쓰지 않는다).
 * - 사업자번호: 상세 화면 데이터 `ds_brNo` 첫 행의 `BRNO`(하이픈 없는 열 자리)와 `CNPT_NM`. eaT가 인증서 창에 넘기는 그 값이다.
 * - 넣을 수 있음: 상세 화면 데이터 `ds_eftInfo` 첫 행의 `BID_ABLE_YN`·`BID_LIMIT_RES`.
 * - 넣은 금액: 같은 행의 `EFT_ALL_AMT`. 안 넣은 공고에서는 null이다(실측). 같은 행의 서명·보증서 칸은 읽지 않는다.
 * - 기초가격: `ds_info` 첫 행의 `BGNG_PRC`. eaT 투찰률 표시의 분모다.
 * - 입찰금액 칸: `div_main.form.div_sub19.form.div_sub19BidInfo04.form.mse_eftAllAmt`(MaskEdit), 옆 표시 `sta_expBidPct`.
 *   단가계약이면 `div_sub19BidInfo03`이 보인다(총액계약이면 숨김).
 */
const WORK_FRAMES = ['VFS_MAIN', 'HFS_MAIN', 'VFS_WORK', 'FS_WORK'] as const;
const BID_NUMBER_PATH = ['div_main', 'div_baseInfo1', 'div_sub1'] as const;
const BID_INFO_PATH = ['div_main', 'div_sub19'] as const;
/** 화면 DOM id의 앞부분이다. Nexacro는 부모 이름을 이어 DOM id를 만든다. 가운데에 앞 창 이름이 들어간다. */
const WORK_DOM_PREFIX = 'mainframe.VFS_MAIN.HFS_MAIN.VFS_WORK.FS_WORK';
const AMOUNT_DOM_SUFFIX = 'form.div_work.form.div_main.form.div_sub19.form.div_sub19BidInfo04.form.mse_eftAllAmt:input';

/** Nexacro Dataset에서 쓰는 두 읽기다. */
interface NexacroDataset {
  getRowCount(): number;
  getColumn(row: number, column: string): unknown;
  /** 열이 없으면 -1이다. 시험 대역에는 없을 수 있다. */
  getColIndex?(column: string): number;
}

/** 이 모듈이 읽는 Nexacro 전역과 DOM의 최소 모양이다. 나머지는 모르는 값(unknown)으로 따라 내려간다. */
export interface NexacroHost {
  readonly nexacro?: { getApplication?: () => unknown } | undefined;
  readonly document?: { getElementById(id: string): unknown } | undefined;
}

export function property(value: unknown, name: string): unknown {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>)[name] : undefined;
}

function asDataset(value: unknown): NexacroDataset | null {
  return typeof property(value, 'getRowCount') === 'function' && typeof property(value, 'getColumn') === 'function'
    ? (value as NexacroDataset)
    : null;
}

/**
 * eaT 응답의 금액 열(`EFT_ALL_AMT`·`BGNG_PRC`)은 `bigdecimal`이고, Nexacro Dataset은 그 값을 글자나 숫자가 아니라 `nexacro.Decimal`
 * 객체로 준다(#1351, 공개 nexacro17 런타임 `Data.js`의 `toDecimalFromText`). 런타임도 이 객체를 `_type_name`으로 가린다.
 */
function isDecimal(value: unknown): value is { toString(): string } {
  return property(value, '_type_name') === 'Decimal';
}

export function text(value: unknown): string | null {
  if (typeof value === 'string') return value;
  // 개발자 안내서가 정한 꺼내는 길은 toString()이다. valueOf()·Number()는 부동소수로 뭉개므로 쓰지 않는다.
  if (isDecimal(value)) return value.toString();
  return typeof value === 'number' && Number.isFinite(value) ? String(value) : null;
}

export function firstRow(dataset: unknown, column: string): string | null {
  const rows = asDataset(dataset);
  if (rows === null || rows.getRowCount() < 1) return null;
  return text(rows.getColumn(0, column));
}

/**
 * 열이 아예 없거나 값이 모르는 형식이면 null(안 넣음)과 가를 수 없으니 숫자가 아닌 글자를 돌려 판정이 "못 읽음"으로 두게 한다. eaT가
 * 열 이름이나 형식을 바꾸면 넣은 공고를 "안 넣음"으로 남기는 대신 관측을 내지 않는다(AGENTS 3).
 */
export const MISSING_COLUMN = '열 없음';
const UNKNOWN_FORMAT = '모르는 형식';

function firstRowColumn(dataset: unknown, column: string): string | null {
  const rows = asDataset(dataset);
  if (rows === null) return null;
  if (typeof rows.getColIndex === 'function' && rows.getColIndex(column) < 0) return MISSING_COLUMN;
  if (rows.getRowCount() < 1) return null;
  const value = rows.getColumn(0, column);
  return value === null || value === undefined ? null : text(value) ?? UNKNOWN_FORMAT;
}

/** `form` 아래로 Div 이름을 따라 내려간다. Nexacro Div는 불러온 폼을 `form`에 둔다. */
function descend(form: unknown, path: readonly string[]): unknown {
  let current = form;
  for (const name of path) current = property(property(current, name), 'form');
  return current;
}

/** Nexacro 표시 속성은 불(boolean)이거나 "false" 같은 글자다. */
export function isOff(value: unknown): boolean {
  return value === false || value === 'false';
}

/** 앞에 있는 업무 화면이다: 앞 창 이름(DOM id에만 쓴다), 폼 주소, 불러온 화면 폼. */
export interface ActiveScreen {
  readonly frameName: string | null;
  readonly url: string | null;
  readonly form: unknown;
}

export function activeScreen(host: NexacroHost): ActiveScreen {
  const application = host.nexacro?.getApplication?.();
  let frameSet: unknown = property(application, 'mainframe');
  for (const name of WORK_FRAMES) frameSet = property(frameSet, name);
  const getActiveFrame = property(frameSet, 'getActiveFrame');
  const frame: unknown = typeof getActiveFrame === 'function' ? getActiveFrame.call(frameSet) : undefined;
  const work = property(property(frame, 'form'), 'div_work');
  return { frameName: text(property(frame, 'name')), url: text(property(work, 'url')), form: property(work, 'form') };
}

/** 입찰금액 칸과 그 둘레다. 칸이 없으면 `amount`가 undefined다. */
export interface AmountParts {
  readonly amount: unknown;
  readonly rateLabel: unknown;
  readonly unitPriceGroup: unknown;
  readonly input: unknown;
}

export function amountParts(host: NexacroHost, screen: ActiveScreen): AmountParts {
  const info = descend(screen.form, BID_INFO_PATH);
  const amountForm = property(property(info, 'div_sub19BidInfo04'), 'form');
  const input = screen.frameName === null
    ? null
    : host.document?.getElementById(`${WORK_DOM_PREFIX}.${screen.frameName}.${AMOUNT_DOM_SUFFIX}`) ?? null;
  return {
    amount: property(amountForm, 'mse_eftAllAmt'),
    rateLabel: property(amountForm, 'sta_expBidPct'),
    unitPriceGroup: property(info, 'div_sub19BidInfo03'),
    input,
  };
}

/** 칸이 보이고 켜져 있고 읽기 전용이 아니면 쓸 수 있다. */
export function amountFieldState(amount: unknown): 'editable' | 'locked' | null {
  if (typeof amount !== 'object' || amount === null) return null;
  const usable = !isOff(property(amount, 'visible')) && !isOff(property(amount, 'enable')) && property(amount, 'readonly') !== true;
  return usable ? 'editable' : 'locked';
}

function amountState(host: NexacroHost, screen: ActiveScreen) {
  const parts = amountParts(host, screen);
  const group = parts.unitPriceGroup;
  return {
    amountField: amountFieldState(parts.amount),
    amountValue: text(property(parts.amount, 'value')),
    amountText: text(property(parts.input, 'value')),
    bidRateText: text(property(parts.rateLabel, 'text')),
    unitPriceShown: typeof group !== 'object' || group === null ? null : isOff(property(group, 'visible')) ? 'N' : 'Y',
  };
}

/**
 * Nexacro가 아직 없거나(페이지를 여는 중) 자리가 바뀌었으면 그 값은 null이다. 어떤 값에서 던져도 빈 상태로 돌린다 — 읽기 실패가
 * eaT 화면을 멈추게 하지 않는다.
 */
export function readNexacroState(host: NexacroHost): EatPageState {
  try {
    const application = host.nexacro?.getApplication?.();
    const user = property(application, 'gds_UserInfo');
    const screen = activeScreen(host);
    const form = screen.form;
    return {
      screenUrl: screen.url,
      bidNumber: text(property(property(descend(form, BID_NUMBER_PATH), 'edt_elctrnBidNo'), 'value')),
      signedInFirmCode: firstRow(user, 'CNPT_CD'),
      signedInFirmName: firstRow(user, 'CNPT_NM'),
      detailFirmName: firstRow(property(form, 'ds_brNo'), 'CNPT_NM'),
      businessNumber: firstRow(property(form, 'ds_brNo'), 'BRNO'),
      bidAbleYn: firstRow(property(form, 'ds_eftInfo'), 'BID_ABLE_YN'),
      bidLimitReason: firstRow(property(form, 'ds_eftInfo'), 'BID_LIMIT_RES'),
      submittedAmount: firstRowColumn(property(form, 'ds_eftInfo'), 'EFT_ALL_AMT'),
      baseAmount: firstRow(property(form, 'ds_info'), 'BGNG_PRC'),
      ...amountState(host, screen),
    };
  } catch {
    return EMPTY_EAT_PAGE_STATE;
  }
}
