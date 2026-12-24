/**
 * @module 책임: 상태 사전(`@eatbid/state-words`)의 안내 한 장을 패널 맨 위 판(값 판과 같은 자리·같은 꼴)에 그린다 — 안내 제목, 도움말, 사실 줄, 단추,
 * 값이 없는 공고의 지난 낙찰 칸과 만료 표지. 사전이 글을 바꾸면 여기만 따라가고, 어느 안내를 고를지는 judge가 정한다.
 */
import type { Temporal } from '@eatbid/domain';
import { CUSTOMER_STATES, customerStateCopy, type CustomerStateCopy, type HelpAnchor } from '@eatbid/state-words';

import type { NoValueState } from '../judge/panel-body';
import type { PanelView } from '../judge/panel-view';
import type { PastAwards } from '../judge/past-awards';
import { button, element, outIcon, type Children } from './dom';
import { big, caption, firmTitle, hero, skeleton, slot, type Tone } from './hero';

/** 도움말 단추가 부탁하는 일이다. 크롬 API는 진입점이 넘긴다. */
export type OpenHelp = (anchor: HelpAnchor) => void;

export interface StateCardOptions {
  readonly openHelp: OpenHelp;
  readonly tone: Tone;
  /** 판 제목의 사업장이다. null이면 사업장 없이 `eatbid 값`이다. */
  readonly firmName: string | null;
  readonly buttons?: Children;
  /** 사전의 사실 줄 대신 보일 줄이다. 확인표가 이미 가진 사실(학교·하한율)을 되풀이하지 않을 때 빈 목록을 준다. */
  readonly detail?: readonly (string | Node)[];
  readonly alert?: boolean;
  /**
   * 값 자리를 흐린 고정 글로 채운다. 이용권이 없을 때 앞으로 넣을 공고의 값을 가려서 보인다는 12-14 결정이다(#1150). 서버는 이용권 없는
   * 계정에 값을 싣지 않으므로 이 글은 실제 값이 아니라 칸 모양이다.
   */
  readonly locked?: boolean;
  /** 값이 없는 공고의 아래쪽 흰 칸이다. */
  readonly low?: HTMLElement | null;
}

/** 흐린 값 자리의 고정 글이다. 실제 값이 아니다. */
const LOCKED_PLACEHOLDER = '90.000';

function lockedValue(document: Document): HTMLElement {
  const node = big(document, LOCKED_PLACEHOLDER, '%', { testId: 'panel-locked' });
  node.classList.add('blur');
  node.setAttribute('aria-hidden', 'true');
  return node;
}

/**
 * 안내 한 장이다. 제목은 무슨 일, 둘째 줄들은 사전이 정한 사실, 단추는 할 일이다(state-words §1 원칙 4). 사전이 도움말 글을 이은 표지면 단추 줄 끝에
 * `도움말`을 둔다 — 값이 안 뜬 까닭을 사장님이 혼자 풀 수 있게 한다.
 */
export function stateCard(document: Document, copy: CustomerStateCopy, options: StateCardOptions): HTMLElement {
  const message = element(document, 'p', { className: 'msg', testId: 'panel-message' }, [copy.title]);
  message.setAttribute('role', options.alert === true ? 'alert' : 'status');
  message.dataset.state = copy.code;
  const help = CUSTOMER_STATES[copy.code].help;
  const buttons = options.buttons ?? [];
  return hero(document, {
    tone: options.tone,
    title: firmTitle(document, options.firmName, 'eatbid 값'),
    body: [
      options.locked === true ? lockedValue(document) : null,
      message,
      ...(options.detail ?? copy.detail).map((line) => caption(document, [line], 'panel-detail')),
      options.low ?? null,
    ],
    actions: [...buttons, help === undefined ? null : helpButton(document, help, options.openHelp, buttons.length === 0)],
  });
}

/**
 * 값을 내지 않는 공고의 흰 칸이다. eatbid 값이 없어도 이 학교에서 같은 하한율로 난 가장 최근 낙찰은 보인다. 큰 숫자는 낙찰 값이라 호박색이고, 하한율을
 * 함께 적어 90% 공고의 낙찰과 섞이지 않게 한다.
 */
export function pastSlot(document: Document, past: PastAwards | null, floorRate: string | null): HTMLElement | null {
  if (past === null) return null;
  const title = element(document, 'p', {}, [element(document, 'b', {}, ['이 학교 지난 낙찰'])]);
  if (past.state === 'pending') return slot(document, [title, element(document, 'p', {}, [skeleton(document, '하한율 88%, 11-20')])], 'panel-past-slot', 'low');
  const floor = floorRate === null ? '하한율이 같은' : `하한율 ${floorRate}`;
  if (past.state === 'none') return slot(document, [title, element(document, 'p', {}, [`${floor} 공고의 낙찰 기록이 없어요`])], 'panel-past-slot', 'low');
  const { latest } = past;
  return slot(document, [element(document, 'div', { className: 'last' }, [
    title,
    element(document, 'p', {}, [latest.winner]),
    element(document, 'p', {}, [floorRate === null ? latest.day : `${floor}, ${latest.day}`]),
    element(document, 'strong', {}, [latest.percent, element(document, 'small', {}, ['%'])]),
  ])], 'panel-past-slot', 'low');
}

/**
 * 사이트의 공개 도움말(`/help`, #706)이 운영에 떠 있는가다. 없는 동안에는 단추가 로그인 화면이나 없는 화면으로 가서 막힌 사장님을 한 번 더
 * 막았다(#1065 B2). #706이 운영에 뜬 뒤 켰다 — 도움말 화면을 내리면 이 값을 다시 끈다.
 */
export const HELP_PAGE_PUBLISHED = true;

/** 패널을 떠나 사이트의 공개 도움말을 여는 단추다. 할 일 단추가 있으면 그 옆에 좁게, 없으면 폭 전체에 둔다. */
function helpButton(document: Document, anchor: HelpAnchor, openHelp: OpenHelp, alone: boolean): HTMLButtonElement | null {
  if (!HELP_PAGE_PUBLISHED) return null;
  return button(document, alone ? ['도움말', outIcon(document)] : ['도움말'], () => openHelp(anchor), alone ? 'grow' : 'copy', 'panel-help');
}

/**
 * 값 없음 까닭을 사전 글로 옮긴다. 학교 이름이나 하한율을 읽지 못했으면 그 사실 줄만 빼고 제목은 사전 그대로 둔다 — 빈 사실을 지어
 * 넣지 않는다.
 */
export function noValueCopy(state: NoValueState, today: PanelView['today']): CustomerStateCopy {
  switch (state.code) {
    case 'value.pass-waiting':
      return customerStateCopy('value.pass-waiting');
    case 'value.pass-ended':
      return customerStateCopy('value.pass-ended', { expiresOn: state.expiresOn, today });
    case 'value.not-yet':
      return state.schoolName === null ? titleOnly('value.not-yet', []) : customerStateCopy('value.not-yet', { schoolName: state.schoolName });
    case 'value.not-offered':
      // 하한율은 이 공고에 값을 내지 않는 까닭을 짐작하게 하는 사실이라, 학교 이름을 못 읽었어도 하한율 줄은 사전 글 그대로 남긴다.
      if (state.floorRate === null) return titleOnly('value.not-offered', state.schoolName === null ? [] : [state.schoolName]);
      return withoutBlank(customerStateCopy('value.not-offered', { schoolName: state.schoolName ?? '', floorRate: state.floorRate }));
  }
}

/** 읽지 못한 사실을 빈 글로 넘긴 줄을 걷는다. 빈 줄을 그리면 자리만 차지한다. */
function withoutBlank(copy: CustomerStateCopy): CustomerStateCopy {
  return { ...copy, detail: copy.detail.filter((line) => line !== '') };
}

/** 사실이 모자란 표지의 제목만 사전에서 가져온다. 두 표지의 제목은 사실 없이 정해진 글이다. */
function titleOnly(code: 'value.not-yet' | 'value.not-offered', detail: readonly string[]): CustomerStateCopy {
  const text = CUSTOMER_STATES[code].title;
  if (typeof text !== 'string') throw new Error(`상태 사전 ${code}의 제목이 사실을 요구한다`);
  return { code, title: text, detail };
}

/** 사전 표지의 첫 단추 글이다. 단추 글을 패널이 따로 쓰지 않게 한다. */
export function actionLabel(code: 'eatbid.sign-in' | 'eatbid.setup' | 'eatbid.forbidden' | 'business.unregistered'): string {
  const label = CUSTOMER_STATES[code].actions[0]?.label;
  if (label === undefined) throw new Error(`상태 사전 ${code}에 단추가 없다`);
  return label;
}

/**
 * 만료일 7일 안이면 제목 줄 끝에 붙는 표지다(`value.pass-ending`). 누르면 연장하는 길을 적은 도움말이 열린다 — 패널에는 고객이 읽을 연락처 원천이
 * 아직 없다.
 */
export function passEnding(document: Document, expiresOn: Temporal.PlainDate, today: PanelView['today'], openHelp: OpenHelp): HTMLElement {
  const copy = customerStateCopy('value.pass-ending', { expiresOn, today });
  const text = copy.label ?? copy.title;
  const help = CUSTOMER_STATES['value.pass-ending'].help;
  if (help === undefined || !HELP_PAGE_PUBLISHED) return element(document, 'span', { className: 'tag', testId: 'panel-pass-ending' }, [text]);
  const node = element(document, 'button', { className: 'tag', testId: 'panel-pass-ending' }, [text, outIcon(document)]);
  node.type = 'button';
  node.setAttribute('aria-label', `이용권 ${text}, 도움말 열기`);
  node.addEventListener('click', () => openHelp(help));
  return node;
}
