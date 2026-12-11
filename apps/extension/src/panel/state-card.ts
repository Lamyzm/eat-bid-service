/**
 * @module 책임: 상태 사전(`@eatbid/state-words`)의 표지 한 장을 패널 자리에 그린다 — 제목·사실 줄·단추 글·도움말 단추와 만료 칩.
 * 사전이 글을 바꾸면 여기만 따라가고, 어느 표지를 고를지는 judge의 `PanelView`가 정한다.
 */
import type { Temporal } from '@eatbid/domain';
import { CUSTOMER_STATES, customerStateCopy, type CustomerStateCopy, type HelpAnchor } from '@eatbid/state-words';

import type { NoValueState, PanelView } from '../judge/panel-view';
import { card, element, outIcon, type Children } from './dom';

/** 도움말 단추가 부탁하는 일이다. 크롬 API는 진입점이 넘긴다. */
export type OpenHelp = (anchor: HelpAnchor) => void;

/**
 * 상태 표지 한 장이다. 제목은 무슨 일, 둘째 줄들은 사전이 정한 사실, 단추는 할 일이다(state-words §1 원칙 4). 사전이 도움말 글을 이은 표지면
 * 제목 바로 아래에 `도움말`을 둔다(시안 ⑩ "표지 옆 도움말") — 값이 안 뜬 까닭을 사장님이 혼자 풀 수 있게, 그 까닭을 말하는 제목에 붙인다.
 */
export function stateCard(
  document: Document,
  copy: CustomerStateCopy,
  options: { readonly openHelp: OpenHelp; readonly buttons?: Children; readonly heading?: 'title' | 'reason'; readonly alert?: boolean },
): HTMLElement {
  const heading = element(document, 'p', { className: options.heading === 'reason' ? 'reason' : 't', testId: 'panel-message' }, [copy.title]);
  heading.setAttribute('role', options.alert === true ? 'alert' : 'status');
  heading.dataset.state = copy.code;
  const help = CUSTOMER_STATES[copy.code].help;
  return card(document, [
    heading,
    help === undefined ? null : helpLink(document, help, options.openHelp),
    ...copy.detail.map((line) => element(document, 'p', { className: 'note', testId: 'panel-detail' }, [line])),
    ...(options.buttons ?? []),
  ]);
}

/** 패널을 떠나 사이트의 공개 도움말을 여는 글 단추다. 넣기·로그인 단추와 다투지 않게 밑줄 글로 둔다. */
function helpLink(document: Document, anchor: HelpAnchor, openHelp: OpenHelp): HTMLButtonElement {
  const link = element(document, 'button', { className: 'link help', testId: 'panel-help' }, ['도움말', outIcon(document)]);
  link.type = 'button';
  link.addEventListener('click', () => openHelp(anchor));
  return link;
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
 * 만료일 7일 안이면 값과 넣기 단추 **아래**에 붙는 칩이다(`value.pass-ending`, 시안 ⑩ 결정 C). 넣기 단추와 다투지 않게 단추 아래에 두고,
 * 연장 길은 도움말 글이 맡는다 — 패널에는 고객이 읽을 연락처 원천이 아직 없다.
 */
export function passEnding(document: Document, expiresOn: Temporal.PlainDate, today: PanelView['today'], openHelp: OpenHelp): HTMLElement {
  const copy = customerStateCopy('value.pass-ending', { expiresOn, today });
  const chip = element(document, 'p', { className: 'chip caution', testId: 'panel-pass-ending' }, [copy.label ?? copy.title]);
  const help = CUSTOMER_STATES['value.pass-ending'].help;
  return element(document, 'div', { className: 'ending' }, [chip, help === undefined ? null : helpLink(document, help, openHelp)]);
}
