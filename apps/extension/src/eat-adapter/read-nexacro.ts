/**
 * @module 책임: eaT 페이지의 Nexacro 객체에서 확장이 쓰는 값 여덟 개를 꺼내는 자리 표를 소유한다. eaT 화면 구조가 바뀌면 이 파일만
 * 고친다(ADR 0078 결정 3). 이 파일은 eaT 페이지 쪽(MAIN world)에서 돈다.
 *
 * 읽기만 한다. 폼 함수·`set_*`·transaction은 부르지 않고, 값을 읽는 것(`getColumn`·`getRowCount`·`getActiveFrame`, 속성)만 한다 —
 * eaT에 요청을 더 만들지 않고 화면 상태를 바꾸지 않기 위해서다(ADR 0077).
 */
import { EMPTY_EAT_PAGE_STATE, type EatPageState } from '../judge/eat-page-state';

/**
 * 자리 표다(2026-12-06 로그인 eaT 실측, 저장소 밖 `eat-capture/snapshots/screens-logged-in.md`).
 *
 * - 화면: `mainframe.VFS_MAIN.HFS_MAIN.VFS_WORK.FS_WORK`의 앞 창(`getActiveFrame()`)이 담은 `div_work.url`. 창 이름은 열 때마다
 *   달라 쓰지 않고, 숨은 탭도 DOM에서는 보이는 것으로 나와 DOM으로 가르지 않는다.
 * - 공고번호: 그 화면 `div_main.form.div_baseInfo1.form.div_sub1.form.edt_elctrnBidNo`의 value(글자가 아니라 읽기 전용 입력칸).
 * - 로그인 업체: 앱 전역 `gds_UserInfo`의 `CNPT_CD`·`CNPT_NM`. 사업자번호 열은 없다(`TELNO`가 열 자리라 꼴 검사에 걸리니 쓰지 않는다).
 * - 사업자번호: 상세 화면 데이터 `ds_brNo` 첫 행의 `BRNO`(하이픈 없는 열 자리)와 `CNPT_NM`. eaT가 인증서 창에 넘기는 그 값이다.
 * - 넣을 수 있음: 상세 화면 데이터 `ds_eftInfo` 첫 행의 `BID_ABLE_YN`·`BID_LIMIT_RES`.
 */
const WORK_FRAMES = ['VFS_MAIN', 'HFS_MAIN', 'VFS_WORK', 'FS_WORK'] as const;
const BID_NUMBER_PATH = ['div_main', 'div_baseInfo1', 'div_sub1'] as const;

/** Nexacro Dataset에서 쓰는 두 읽기다. */
interface NexacroDataset {
  getRowCount(): number;
  getColumn(row: number, column: string): unknown;
}

/** 이 모듈이 읽는 Nexacro 전역의 최소 모양이다. 나머지는 모르는 값(unknown)으로 따라 내려간다. */
export interface NexacroHost {
  readonly nexacro?: { getApplication?: () => unknown } | undefined;
}

function property(value: unknown, name: string): unknown {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>)[name] : undefined;
}

function asDataset(value: unknown): NexacroDataset | null {
  return typeof property(value, 'getRowCount') === 'function' && typeof property(value, 'getColumn') === 'function'
    ? (value as NexacroDataset)
    : null;
}

function text(value: unknown): string | null {
  if (typeof value === 'string') return value;
  return typeof value === 'number' && Number.isFinite(value) ? String(value) : null;
}

function firstRow(dataset: unknown, column: string): string | null {
  const rows = asDataset(dataset);
  if (rows === null || rows.getRowCount() < 1) return null;
  return text(rows.getColumn(0, column));
}

/** 앞에 있는 업무 화면 칸(`div_work`)이다. Nexacro Div는 불러온 폼을 `form`에, 그 폼 주소를 `url`에 둔다. */
function activeWork(application: unknown): unknown {
  let frame: unknown = property(application, 'mainframe');
  for (const name of WORK_FRAMES) frame = property(frame, name);
  const getActiveFrame = property(frame, 'getActiveFrame');
  if (typeof getActiveFrame !== 'function') return undefined;
  return property(property(getActiveFrame.call(frame), 'form'), 'div_work');
}

function bidNumberOf(screenForm: unknown): string | null {
  let form = screenForm;
  for (const name of BID_NUMBER_PATH) form = property(property(form, name), 'form');
  return text(property(property(form, 'edt_elctrnBidNo'), 'value'));
}

/**
 * Nexacro가 아직 없거나(페이지를 여는 중) 자리가 바뀌었으면 그 값은 null이다. 어떤 값에서 던져도 빈 상태로 돌린다 — 읽기 실패가
 * eaT 화면을 멈추게 하지 않는다.
 */
export function readNexacroState(host: NexacroHost): EatPageState {
  try {
    const application = host.nexacro?.getApplication?.();
    const user = property(application, 'gds_UserInfo');
    const work = activeWork(application);
    const screenForm = property(work, 'form');
    return {
      screenUrl: text(property(work, 'url')),
      bidNumber: bidNumberOf(screenForm),
      signedInFirmCode: firstRow(user, 'CNPT_CD'),
      signedInFirmName: firstRow(user, 'CNPT_NM'),
      detailFirmName: firstRow(property(screenForm, 'ds_brNo'), 'CNPT_NM'),
      businessNumber: firstRow(property(screenForm, 'ds_brNo'), 'BRNO'),
      bidAbleYn: firstRow(property(screenForm, 'ds_eftInfo'), 'BID_ABLE_YN'),
      bidLimitReason: firstRow(property(screenForm, 'ds_eftInfo'), 'BID_LIMIT_RES'),
    };
  } catch {
    return EMPTY_EAT_PAGE_STATE;
  }
}
