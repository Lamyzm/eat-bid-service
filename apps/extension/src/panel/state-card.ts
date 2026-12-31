/**
 * @module 책임: 상태 사전(`@eatbid/state-words`)의 안내 한 장을 패널 맨 위 회색 판에, 값이 없는 공고의 까닭을 값 판에 그린다. 도움말 단추와 만료 표지도 여기에
 * 있다. 사전이 글을 바꾸면 여기만 따라가고, 어느 안내를 고를지는 judge가 정한다.
 */
import type { Temporal } from '@eatbid/domain';
import { CUSTOMER_STATES, customerStateCopy, type CustomerStateCopy, type HelpAnchor } from '@eatbid/state-words';

import { lacksPass, noValueWords } from '../judge/no-value';
import type { NoValueState } from '../judge/panel-body';
import type { PanelView } from '../judge/panel-view';
import { button, element, icon, type Children } from './dom';
import { detail, hero, messageHero, note, word } from './hero';

/** 도움말 단추가 부탁하는 일이다. 크롬 API는 진입점이 넘긴다. */
export type OpenHelp = (anchor: HelpAnchor) => void;

/** 할 일 단추 하나의 글과 하는 일이다. */
export interface GuideAction {
  readonly label: string;
  readonly testId: string;
  onPress(): void;
}

export interface GuideOptions {
  readonly openHelp: OpenHelp;
  readonly action?: GuideAction | null;
  /** 사전의 사실 줄 대신 보일 줄이다. */
  readonly detail?: Children;
  readonly alert?: boolean;
}

/**
 * 안내 한 장이다. 제목은 무슨 일, 둘째 줄들은 사전이 정한 사실, 단추는 할 일이다(state-words §1 원칙 4). 사전이 도움말 글을 이은 표지면 단추 줄 끝에
 * `도움말`을 둔다 — 값이 안 뜬 까닭을 사장님이 혼자 풀 수 있게 한다.
 */
export function guideCard(document: Document, copy: CustomerStateCopy, { openHelp, action = null, detail: given, alert = false }: GuideOptions): HTMLElement {
  const { help } = CUSTOMER_STATES[copy.code];
  return messageHero(document, {
    title: [copy.title],
    code: copy.code,
    alert,
    detail: (given ?? [...copy.detail]).map((line) => (line === null ? null : detail(document, [line]))),
    actions: [
      action === null ? null : button(document, [action.label], action.onPress, 'go', action.testId),
      help === undefined ? null : helpButton(document, help, openHelp, action === null),
    ],
  });
}

/**
 * 값이 없는 공고의 판이다. 값 판과 같은 틀이라 아래 칸이 밀리지 않는다. 이용권이 없거나 끝난 계정에는 할 일을 적은 도움말을, 나머지에는 사이트에서 이 공고를
 * 보는 단추를 둔다.
 */
export function noValueCard(document: Document, view: PanelView, state: NoValueState, site: HTMLElement | null, openHelp: OpenHelp): HTMLElement {
  const { word: big, line } = noValueWords(state, view.today);
  const { help } = CUSTOMER_STATES[state.code];
  const node = word(document, big, 'panel-message');
  node.dataset.state = state.code;
  return hero(document, {
    tone: 'blue',
    firmName: view.firmName,
    label: 'eatbid 추천',
    big: node,
    amount: line === null ? [] : [element(document, 'span', { testId: 'panel-detail' }, [line])],
    note: note(document, []),
    actions: [lacksPass(state) && help !== undefined ? helpButton(document, help, openHelp, true) : site],
  });
}

/**
 * 사이트의 공개 도움말(`/help`, #706)이 운영에 떠 있는가다. 없는 동안에는 단추가 로그인 화면이나 없는 화면으로 가서 막힌 사장님을 한 번 더
 * 막았다(#1065 B2). #706이 운영에 뜬 뒤 켰다 — 도움말 화면을 내리면 이 값을 다시 끈다.
 */
export const HELP_PAGE_PUBLISHED = true;

/** 패널을 떠나 사이트의 공개 도움말을 여는 단추다. 할 일 단추가 있으면 그 옆에 좁게, 없으면 폭 전체에 둔다. */
function helpButton(document: Document, anchor: HelpAnchor, openHelp: OpenHelp, alone: boolean): HTMLButtonElement | null {
  if (!HELP_PAGE_PUBLISHED) return null;
  return button(document, ['도움말'], () => openHelp(anchor), alone ? 'cp wide' : 'cp', 'panel-help');
}

/** 사전 표지의 첫 단추 글이다. 단추 글을 패널이 따로 쓰지 않게 한다. */
export function actionLabel(code: 'eatbid.sign-in' | 'eatbid.setup' | 'eatbid.forbidden' | 'business.unregistered' | 'block.read-failed'): string {
  const label = CUSTOMER_STATES[code].actions[0]?.label;
  if (label === undefined) throw new Error(`상태 사전 ${code}에 단추가 없다`);
  return label;
}

/**
 * 만료일 7일 안이면 사업장 이름 줄 끝에 붙는 표지다(`value.pass-ending`). 누르면 연장하는 길을 적은 도움말이 열린다 — 패널에는 고객이 읽을 연락처 원천이
 * 아직 없다.
 */
export function passEnding(document: Document, expiresOn: Temporal.PlainDate, today: PanelView['today'], openHelp: OpenHelp): HTMLElement {
  const copy = customerStateCopy('value.pass-ending', { expiresOn, today });
  const text = copy.label ?? copy.title;
  const { help } = CUSTOMER_STATES['value.pass-ending'];
  if (help === undefined || !HELP_PAGE_PUBLISHED) return element(document, 'span', { className: 'tag', testId: 'panel-pass-ending' }, [text]);
  const node = button(document, [text, icon(document, 'out', 13)], () => openHelp(help), 'tag', 'panel-pass-ending');
  node.setAttribute('aria-label', `이용권 ${text}, 도움말 열기`);
  return node;
}
