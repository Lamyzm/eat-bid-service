/**
 * @module 책임: 사이드 패널 한 장(업체 이름과 로그인 계정 → eatbid 값 판이나 상태 표지 → 금액 칸에 넣기 → 사이트에서 로그아웃)의 DOM을
 * 그리는 panel 칸의 화면을 소유한다. 무엇을 보일지는 judge의 `PanelView`가, 상태의 글은 상태 사전(`@eatbid/state-words`)이 정하고, 여기서는
 * 그 글을 #318 B안·#383 시안 ⑩ 자리(업체 24px·값 32px)에 그리기만 한다.
 */
import { CUSTOMER_STATES, customerStateCopy, type HelpAnchor } from '@eatbid/state-words';

import type { FillResult } from '../judge/amount-fill';
import { formatWon, type FillOrder, type PanelBody, type PanelView, type UpdateProgress } from '../judge/panel-view';
import { button, card, element, outIcon, type Children } from './dom';
import { actionLabel, noValueCopy, passEnding, stateCard } from './state-card';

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
  /** 그 표지의 공개 도움말 글을 사이트에서 연다(ADR 0096 결정 3). */
  openHelp(anchor: HelpAnchor): void;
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

/** 상태마다 몸을 그린다. */
function body(document: Document, view: PanelView, state: PanelBody, act: PanelActions): Children {
  switch (state.kind) {
    case 'checking':
      return [stateCard(document, customerStateCopy('loading'), { openHelp: act.openHelp })];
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
    case 'eatbid-sign-in':
      return [stateCard(document, customerStateCopy('eatbid.sign-in'), {
        openHelp: act.openHelp,
        buttons: [button(document, [actionLabel('eatbid.sign-in')], act.signIn, 'primary full')],
      })];
    case 'eatbid-setup':
      return [stateCard(document, customerStateCopy('eatbid.setup'), {
        openHelp: act.openHelp,
        buttons: [button(document, [actionLabel('eatbid.setup'), outIcon(document)], act.openSetup, 'primary full')],
      })];
    case 'eat-open-detail':
      return [stateCard(document, customerStateCopy('eat.open-detail'), { openHelp: act.openHelp })];
    case 'eat-sign-in':
      return [stateCard(document, customerStateCopy('eat.sign-in'), { openHelp: act.openHelp })];
    case 'unregistered':
      return [stateCard(document, customerStateCopy('business.unregistered', { businessNumber: state.businessNumber }), {
        openHelp: act.openHelp,
        buttons: [button(
          document,
          [actionLabel('business.unregistered'), outIcon(document)],
          () => act.register(state.businessNumber),
          'primary full',
        )],
      })];
    case 'no-value': // 값 자리라 제목을 값과 같은 32px로 둔다.
      return [stateCard(document, noValueCopy(state.state, view.today), { openHelp: act.openHelp, heading: 'reason' })];
    case 'value':
      return [
        valueCard(document, state),
        state.result === null ? null : done(document, state.result),
        actions(document, view, state, act),
        state.passEnding === null ? null : passEnding(document, state.passEnding, view.today, act.openHelp),
      ];
    case 'forbidden':
      return [stateCard(document, customerStateCopy('eatbid.forbidden'), {
        openHelp: act.openHelp,
        buttons: [button(document, [actionLabel('eatbid.forbidden'), outIcon(document)], act.signOutOnSite, 'second full')],
      })];
    case 'unavailable': {
      const failed = customerStateCopy('block.read-failed', { subject: '값' });
      // 참조 번호 글은 사전의 `page.failed` 사실 줄을 그대로 쓴다. 같은 번호를 두 화면이 다른 말로 부르지 않게 한다.
      const reference = state.referenceId === null ? [] : customerStateCopy('page.failed', { referenceId: state.referenceId }).detail;
      return [stateCard(document, { ...failed, detail: reference }, {
        openHelp: act.openHelp,
        alert: true,
        buttons: [button(document, [CUSTOMER_STATES['block.read-failed'].actions[0]?.label ?? ''], act.retry, 'primary full')],
      })];
    }
  }
}

/** 바닥 줄이다. 로그인 계정과 사이트에서 로그아웃뿐이다(#281 지적 ⑫ 가져감, ⑬ 연습 화면·⑭ 판 번호 버림). */
function foot(document: Document, view: PanelView, act: PanelActions): HTMLElement | null {
  if (!view.eatbidSignedIn) return null;
  // 이 계정으로 값을 볼 수 없으면 표지가 같은 로그아웃을 주 단추로 들고 있다. 같은 말을 두 번 두지 않는다.
  const signOut = view.body.kind === 'forbidden' ? null : element(document, 'button', { className: 'link' }, ['사이트에서 로그아웃']);
  if (signOut !== null) {
    signOut.type = 'button';
    signOut.addEventListener('click', act.signOutOnSite);
  }
  return element(document, 'footer', { className: 'foot' }, [
    element(document, 'span', { testId: 'panel-account' }, [view.account ?? '']),
    signOut,
  ]);
}

/** 새 버전이 필요하거나 eaT에 로그인하지 않았으면 업체 머리를 두지 않는다. eaT 밖 화면은 읽은 업체가 없어 머리가 저절로 빈다. */
const NO_FIRM_HEAD: ReadonlySet<PanelBody['kind']> = new Set(['update-required', 'eat-sign-in']);

export function renderPanel(root: Element, view: PanelView, act: PanelActions): void {
  const document = root.ownerDocument;
  const main = element(document, 'main', { testId: 'panel-body' }, body(document, view, view.body, act));
  main.dataset.state = view.body.kind;
  root.replaceChildren(...[NO_FIRM_HEAD.has(view.body.kind) ? null : firmHead(document, view), main, foot(document, view, act)]
    .filter((node): node is HTMLElement => node !== null));
}
