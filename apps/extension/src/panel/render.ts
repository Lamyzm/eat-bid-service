/**
 * @module 책임: 사이드 패널 한 장(업체 이름 → eatbid 값 판 → 금액 칸에 넣기 → 계정 줄)의 DOM을 그리는 panel 칸의 화면을 소유한다.
 * 무엇을 보일지는 judge의 `PanelView`가 정하고, 여기서는 그 값을 #318 B안 시안(업체 24px·값 32px)대로 그리기만 한다.
 */
import type { FillResult } from '../judge/amount-fill';
import { formatBusinessNumber } from '../judge/eat-page';
import { formatWon, type FillOrder, type NoValueReason, type PanelBody, type PanelView, type UpdateProgress } from '../judge/panel-view';

/** 패널이 바깥에 부탁하는 일이다. 크롬 API는 진입점이 넘기고 panel 칸은 모른다. */
export interface PanelActions {
  signIn(): void;
  openSetup(): void;
  register(businessNumber: string): void;
  signOutOnSite(): void;
  retry(): void;
  /** 사용자가 금액 칸에 넣기를 눌렀다(ADR 0077 조건 1). 패널이 스스로 부르지 않는다. */
  fill(order: FillOrder): void;
  copy(text: string): void;
  /** 서버가 이 버전을 막았을 때 새 버전을 받아 달라고 한다(#488). */
  update(): void;
}

type Children = (Node | string | null)[];

function element<Tag extends keyof HTMLElementTagNameMap>(
  document: Document,
  tag: Tag,
  attributes: { readonly className?: string; readonly testId?: string } = {},
  children: Children = [],
): HTMLElementTagNameMap[Tag] {
  const node = document.createElement(tag);
  if (attributes.className !== undefined) node.className = attributes.className;
  if (attributes.testId !== undefined) node.dataset.testid = attributes.testId;
  node.append(...children.filter((child): child is Node | string => child !== null));
  return node;
}

function button(document: Document, children: Children, onClick: () => void, className: string, testId?: string): HTMLButtonElement {
  const node = element(document, 'button', { className: `btn ${className}`, ...(testId === undefined ? {} : { testId }) }, children);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

/**
 * 넣기 단추 글에는 업체 이름을 늘 붙인다. 누르는 손 밑에 어느 사업장 값인지 있어야 업체를 헷갈려 넣는 사고를 크기가 아니라 구조로
 * 막는다(#281 사장님 판정 2). 이름이 길면 이름 쪽만 말줄임하고 동작 말은 늘 다 보인다.
 */
function labelled(document: Document, firmName: string | null, action: string): Children {
  return [
    firmName === null ? null : element(document, 'span', { className: 'bn' }, [firmName]),
    // flex 안의 빈칸 글자는 그려지지 않는다. 읽는 이름("청솔푸드 금액 칸에 넣기")에만 띄어쓰기를 남긴다.
    firmName === null ? null : ' ',
    element(document, 'span', { className: 'bl' }, [action]),
  ];
}

function firmHead(document: Document, view: PanelView): HTMLElement | null {
  if (view.firmName === null) return null;
  const name = element(document, 'h1', { className: 'firm-name', testId: 'panel-firm' }, [view.firmName]);
  // 두 줄을 넘는 상호는 말줄임한다. 전체 이름은 title로 남긴다.
  name.title = view.firmName;
  return name;
}

/** 꺼졌을 때만 보이는 주의 줄이다. 정상일 때는 로그인 칩을 두지 않는다(#281 지적 ②). */
function warn(document: Document, text: string, testId: string): HTMLElement {
  const node = element(document, 'p', { className: 'warn', testId }, [text]);
  node.setAttribute('role', 'status');
  return node;
}

/** 패널을 떠나 사이트를 여는 단추의 바깥 열기 표지다. 그 자리에서 끝나는 동작으로 읽히지 않게 한다. */
function outIcon(document: Document): SVGElement {
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('width', '18');
  icon.setAttribute('height', '18');
  icon.setAttribute('aria-hidden', 'true');
  icon.setAttribute('class', 'out');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'M14 5h5v5M19 5l-8 8M18 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h4');
  icon.append(path);
  return icon;
}

function card(document: Document, children: Children): HTMLElement {
  return element(document, 'div', { className: 'empty' }, children);
}

function title(document: Document, text: string): HTMLElement {
  const node = element(document, 'p', { className: 't', testId: 'panel-message' }, [text]);
  node.setAttribute('role', 'status');
  return node;
}

type ValueBody = Extract<PanelBody, { kind: 'value' }>;

/** eatbid 값 판이다. 판단 층이라 `eatbid 값` 표지를 붙이고, %가 주 표시이며 원 금액은 보조다(ADR 0074). */
function valueCard(document: Document, state: ValueBody): HTMLElement {
  return element(document, 'section', { className: 'judge', testId: 'panel-value' }, [
    element(document, 'p', { className: 'lbl' }, ['eatbid 값 · 기초금액 대비']),
    element(document, 'p', { className: 'value' }, [
      element(document, 'span', { className: 'pct num', testId: 'panel-percent' }, [`${state.percent}%`]),
      element(document, 'span', { className: 'won num', testId: 'panel-won' }, [`${state.won}원`]),
    ]),
  ]);
}

/**
 * 금액 칸에 넣기와 복사다. 넣기를 켤 조건(ADR 0077 조건 2·5)이 안 맞으면(금액 칸 없는 화면·마감·단가계약·기초가격 다름) 넣기 단추를
 * 그리지 않고 복사만 주 단추로 둔다(시안 7). 넣은 뒤에는 넣기가 보조 단추 `다시 넣기`가 된다 — 사장님이 고친 값을 되돌리라고 밀지
 * 않는다(#281 영업 판정 2).
 */
function actions(document: Document, view: PanelView, state: ValueBody, act: PanelActions): HTMLElement | null {
  const fill = state.fill;
  const copy = state.copy;
  const buttons: HTMLButtonElement[] = [];
  if (fill !== null) {
    const again = state.result !== null;
    buttons.push(button(
      document,
      labelled(document, view.firmName, again ? '다시 넣기' : '금액 칸에 넣기'),
      () => act.fill(fill),
      again ? 'second grow' : 'primary',
      'panel-fill',
    ));
  }
  if (copy !== null) buttons.push(button(document, ['복사'], () => act.copy(copy), fill === null ? 'primary' : 'second', 'panel-copy'));
  if (buttons.length === 0) return null;
  // 업체 이름이 여섯 글자를 넘으면 복사를 아래 줄로 내려 넣기 단추가 폭 전체를 쓴다(시안 19 줄임 규칙).
  const long = (view.firmName?.length ?? 0) > 6 && fill !== null;
  return element(document, 'div', { className: long ? 'acts col' : 'acts' }, buttons);
}

/**
 * 넣은 뒤 eaT 칸을 다시 읽은 대조다(ADR 0077 조건 4). 원 단위로 1원이라도 다르면 다르게 넣음이다(ui-words). 칸을 읽지 못했으면
 * (다른 공고로 옮김, 칸을 못 찾음) 대조를 그리지 않는다 — 모르는 칸을 0원으로 보이면 사장님은 칸이 비었다고 읽는다(AGENTS 3).
 */
function done(document: Document, result: FillResult): HTMLElement | null {
  if (result.fieldAmount === null) return null;
  const filled = result.state === 'filled';
  const check = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  check.setAttribute('viewBox', '0 0 24 24');
  check.setAttribute('width', '20');
  check.setAttribute('height', '20');
  check.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'M5 12.5l4.5 4.5L19 7.5');
  check.append(path);
  const field = element(document, 'div', { className: filled ? 'cmp' : 'cmp first' }, [
    element(document, 'span', { className: 'lbl' }, ['eaT 칸']),
    element(document, 'span', { className: 'pct num', testId: 'panel-field-rate' }, [result.fieldRate === null ? '' : `${result.fieldRate}%`]),
    element(document, 'span', { className: 'num', testId: 'panel-field' }, [`${formatWon(result.fieldAmount)}원`]),
  ]);
  const node = element(document, 'div', { className: 'done', testId: 'panel-compare' }, [
    filled ? element(document, 'p', { className: 'done-row', testId: 'panel-message' }, [check, '금액 칸에 들어갔어요']) : null,
    field,
    element(document, 'p', { className: filled ? 'cmp tag same' : 'cmp tag diff', testId: 'panel-fill-tag' }, [
      filled ? 'eatbid 값과 같게 넣음' : 'eatbid 값과 다르게 넣음',
    ]),
  ]);
  node.setAttribute('aria-live', 'polite');
  return node;
}

const UPDATE_NOTE: Record<UpdateProgress, string | null> = {
  idle: null,
  fetching: null,
  'not-yet': '아직 새 버전이 없어요. 잠시 뒤 다시 눌러 주세요',
  failed: '확인하지 못했어요. 잠시 뒤 다시 눌러 주세요',
};

// 넣을 공고 화면과 같은 말이다(상태 사전 `value.pass-waiting`·`value.not-yet`). 두 화면이 같은 사실을 다른 말로 부르지 않는다(#533).
const NO_VALUE: Record<NoValueReason, string> = { 'outside-pass': '이용권 없음', 'not-computed': '아직 계산 전이에요' };

/** 상태마다 몸을 그린다. 번호는 #281 시안의 상태 번호다. */
function body(document: Document, view: PanelView, state: PanelBody, act: PanelActions): Children {
  switch (state.kind) {
    case 'checking':
      return [card(document, [title(document, '불러오는 중이에요')])];
    case 'update-required': {
      // 값이 안 나오는 까닭이 이 한 줄이라 다른 상태의 제목과 같은 크기로 둔다. 받는 중에는 단추를 끄고 글자로 진행을 보이며,
      // 스토어에 아직 새 버전이 없거나 확인하지 못했으면 그 사실을 보조 줄로 쓰고 다시 누를 수 있게 단추를 되살린다.
      const fetching = state.progress === 'fetching';
      const update = button(document, [fetching ? '받는 중이에요' : '새 버전 받기'], act.update, 'primary full', 'panel-update');
      update.disabled = fetching;
      const text = UPDATE_NOTE[state.progress];
      const note = text === null ? null : element(document, 'p', { className: 'note', testId: 'panel-update-note' }, [text]);
      if (note !== null) {
        note.setAttribute('role', 'status');
        // 다시 그린 뒤 초점이 단추로 돌아올 때 안내 줄이 함께 읽히게 잇는다. 새로 그린 상태 줄은 스크린리더가 놓칠 수 있다.
        note.id = 'panel-update-note';
        update.setAttribute('aria-describedby', note.id);
      }
      return [card(document, [title(document, '새 버전이 필요해요'), note, update])];
    }
    case 'eatbid-sign-in': // 17
      return [card(document, [button(document, ['eatbid 로그인'], act.signIn, 'primary full')])];
    case 'eatbid-setup':
      return [card(document, [button(document, ['사이트에서 처음 설정'], act.openSetup, 'primary full')])];
    case 'not-eat-page': // 16
      return [card(document, [title(document, 'eaT 공고 아님')])];
    case 'eat-sign-in': // 6
      return [card(document, [warn(document, 'eaT 로그인 안 됨', 'panel-warn')])];
    case 'unregistered': // 18 — 자리는 운영자 승인이라 즉시 등록처럼 읽히지 않게 "신청"이다.
      return [card(document, [
        warn(document, '등록 안 됨', 'panel-warn'),
        element(document, 'p', { className: 'kv' }, [
          element(document, 'span', { className: 'k' }, ['사업자번호']),
          element(document, 'span', { className: 'num', testId: 'panel-business-number' }, [formatBusinessNumber(state.businessNumber)]),
        ]),
        button(document, ['사이트에서 사업장 신청', outIcon(document)], () => act.register(state.businessNumber), 'primary full'),
      ])];
    case 'not-detail': // 15
      return [card(document, [title(document, '공고 상세 아님')])];
    case 'no-value': { // 10·12 — 값 자리라 값과 같은 32px로 둔다.
      const reason = element(document, 'p', { className: 'reason', testId: 'panel-message' }, [NO_VALUE[state.reason]]);
      reason.dataset.reason = state.reason;
      return [card(document, [reason])];
    }
    case 'value': // 1·7, 넣은 뒤 8·9
      return [valueCard(document, state), state.result === null ? null : done(document, state.result), actions(document, view, state, act)];
    case 'forbidden':
      return [card(document, [title(document, '이 계정은 아직 값을 볼 수 없어요')])];
    case 'unavailable': { // 14
      const failed = element(document, 'p', { className: 't', testId: 'panel-message' }, ['값을 읽지 못했어요']);
      failed.setAttribute('role', 'alert');
      return [card(document, [failed, button(document, ['다시 시도'], act.retry, 'primary full')])];
    }
  }
}

/** 바닥 줄이다. 로그인 계정과 사이트에서 로그아웃뿐이다(#281 지적 ⑫ 가져감, ⑬ 연습 화면·⑭ 판 번호 버림). */
function foot(document: Document, view: PanelView, act: PanelActions): HTMLElement | null {
  if (!view.eatbidSignedIn) return null;
  const signOut = element(document, 'button', { className: 'link' }, ['사이트에서 로그아웃']);
  signOut.type = 'button';
  signOut.addEventListener('click', act.signOutOnSite);
  return element(document, 'footer', { className: 'foot' }, [
    element(document, 'span', { testId: 'panel-account' }, [view.account ?? '']),
    signOut,
  ]);
}

/** eaT 화면이 아니거나 eaT에 로그인하지 않았으면 업체 이름을 모른다 — 빈 머리를 두지 않는다. */
const NO_FIRM_HEAD: ReadonlySet<PanelBody['kind']> = new Set(['update-required', 'not-eat-page', 'eat-sign-in']);

export function renderPanel(root: Element, view: PanelView, act: PanelActions): void {
  const document = root.ownerDocument;
  const main = element(document, 'main', { testId: 'panel-body' }, body(document, view, view.body, act));
  main.dataset.state = view.body.kind;
  root.replaceChildren(...[NO_FIRM_HEAD.has(view.body.kind) ? null : firmHead(document, view), main, foot(document, view, act)]
    .filter((node): node is HTMLElement => node !== null));
}
