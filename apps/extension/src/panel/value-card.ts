/**
 * @module 책임: 추천이 있는 공고의 맨 위 판(큰 %, 금액, eaT 금액 칸과 견준 줄, 넣기와 복사 단추, 만료 표지)과 불러오는 중의 같은 판을 그린다. 넣기를 켤지와
 * 견준 결과는 judge(`amount-fill`·`panel-body`)가 정하고, 여기서는 그 결과를 글과 단추로 옮긴다.
 */
import type { FillResult } from '../judge/amount-fill';
import type { FillOrder, PanelBody } from '../judge/panel-body';
import type { PanelView } from '../judge/panel-view';
import { formatWon } from '../judge/value-format';
import { button, element, hidden, icon, type Children } from './dom';
import { figureText, hero, note, skeleton } from './hero';
import { passEnding, type OpenHelp } from './state-card';

type ValueBody = Extract<PanelBody, { kind: 'value' }>;

export const ADVICE_LABEL = 'eatbid 추천';

export interface ValueActions {
  /** 사용자가 금액 칸에 넣기를 눌렀다(ADR 0077 조건 1). 패널이 스스로 부르지 않는다. */
  fill(order: FillOrder): void;
  copy(text: string): void;
  openHelp: OpenHelp;
}

/** 넣기 단추와 견준 글을 잇는 id다. 다시 그린 뒤 초점이 단추로 돌아올 때 결과가 함께 읽힌다. */
const FILL_NOTE_ID = 'panel-fill-note';

/**
 * eaT 칸을 읽은 대조다(ADR 0077 조건 4). 원 단위로 1원이라도 다르면 얼마나 다른지 말한다. 칸을 읽지 못했으면(다른 공고로 옮김, 칸이 비었음) 아무 말도
 * 하지 않는다 — 모르는 칸을 0원으로 보이면 사장님은 칸이 비었다고 읽는다(AGENTS 3). 같을 때의 글은 넣기 단추 자리에 있다.
 */
function comparison(document: Document, result: FillResult): Children {
  if (result.state === 'failed') return ['넣지 못했어요. eaT 금액 칸을 확인해 주세요'];
  if (result.state === 'filled' || result.fieldAmount === null) return [];
  const amount = element(document, 'b', { testId: 'panel-field' }, [`${formatWon(result.fieldAmount)}원`]);
  // 칸의 금액은 같은데 화면 글자나 투찰률 표시가 다르다. 금액이 같다고만 하면 사장님이 다른 표시를 놓친다.
  if (result.gap === null) return ['eaT 화면 표시가 달라요. 칸을 확인해 주세요'];
  return ['eaT 금액 칸 ', amount, `, 추천보다 ${result.gap.won} ${result.gap.side === 'above' ? '높아요' : '낮아요'}`];
}

/** 견준 글이 이보다 길면 좁은 폭에서 글자를 줄인다. 판의 높이가 정해져 있어 두 줄로 넘기면 단추가 밀린다. */
const ONE_LINE_NOTE = 38;

const COPY_LABEL = { done: '복사됨', failed: '복사 실패' } as const;

/** 복사 단추다. 결과는 누른 단추의 글로 알린다. 폭이 정해져 있어 글이 바뀌어도 옆 단추가 밀리지 않는다. */
export function copyButton(document: Document, text: string, copied: ValueBody['copied'], idle: string, wide: boolean, copy: ValueActions['copy']): HTMLElement {
  const label = copied === null ? idle : COPY_LABEL[copied];
  const press = button(document, [label], () => copy(text), wide ? 'go' : 'cp', 'panel-copy');
  // 실패 글은 다시 누를 때까지 남는다. 글만 읽으면 무엇을 하는 단추인지 모르므로 읽는 이름에는 동작을 붙인다.
  if (copied === 'failed') press.setAttribute('aria-label', `${label}, 다시 복사`);
  return press;
}

/** 업체 이름이 이보다 길면 넣기 단추를 두 줄로 쓴다. 이름은 말줄임해도 `금액 칸에 넣기`는 늘 다 보인다. */
const ONE_LINE_NAME = 8;

/** 칸이 이미 추천과 같을 때 넣기 단추 자리에 서는 확인이다. 눌리지 않지만 누른 사람의 초점이 사라지지 않게 단추로 둔다. */
function sameMark(document: Document, amount: string): HTMLElement {
  const node = button(document, [
    icon(document, 'check', 18),
    // 금액은 한 줄을 혼자 쓴다. 이름과 같은 줄에 두면 좁은 패널에서 끝자리가 잘린다(#1707).
    element(document, 'span', {}, ['eaT 칸이 추천과 같아요', element(document, 'b', { testId: 'panel-field' }, [`${formatWon(amount)}원`])]),
  ], () => undefined, 'go ok', 'panel-fill');
  node.setAttribute('aria-disabled', 'true');
  // 두 줄로 나뉜 글이라 그대로 읽히면 붙는다. 읽는 이름에서는 쉼표로 가른다.
  node.setAttribute('aria-label', `eaT 금액 칸 ${formatWon(amount)}원, 추천과 같아요`);
  return node;
}

/**
 * 넣기 단추 글에는 업체 이름을 늘 붙인다. 누르는 손 밑에 어느 사업장 값인지 있어야 업체를 헷갈려 넣는 사고를 막는다(#281 사장님 판정 2). 넣기를 켤
 * 조건(ADR 0077 조건 2·5)이 안 맞으면 넣기 단추를 그리지 않고 복사만 주 단추로 둔다.
 */
function fillButton(document: Document, firmName: string | null, state: ValueBody, fill: ValueActions['fill']): HTMLElement | null {
  const { result, fill: order } = state;
  if (result?.state === 'filled' && result.fieldAmount !== null) return sameMark(document, result.fieldAmount);
  if (order === null) return null;
  const long = (firmName?.length ?? 0) > ONE_LINE_NAME;
  const press = button(
    document,
    [
      firmName === null ? null : element(document, 'span', {}, [firmName]),
      // flex 안의 빈칸 글자는 그려지지 않는다. 읽는 이름에만 띄어쓰기를 남긴다.
      firmName === null ? null : ' ',
      element(document, 'b', {}, ['금액 칸에 넣기']),
    ],
    () => fill(order),
    long ? 'go two' : 'go',
    'panel-fill',
  );
  if (result !== null) press.setAttribute('aria-describedby', FILL_NOTE_ID);
  return press;
}

/** 추천 판이다. %가 주 표시이며 원 금액은 그 아래다(ADR 0074). */
export function valueCard(document: Document, view: PanelView, state: ValueBody, act: ValueActions, roll: boolean): HTMLElement {
  const fill = fillButton(document, view.firmName, state, act.fill);
  const compared = note(document, state.result === null ? [] : comparison(document, state.result), 'panel-compare');
  compared.id = FILL_NOTE_ID;
  compared.classList.toggle('long', (compared.textContent ?? '').length > ONE_LINE_NOTE);
  if (state.result !== null) compared.dataset.result = state.result.state;
  return hero(document, {
    tone: 'blue',
    testId: 'panel-value',
    firmName: view.firmName,
    label: ADVICE_LABEL,
    tag: state.passEnding === null ? null : passEnding(document, state.passEnding, view.today, act.openHelp),
    big: figureText(document, state.percent, '%', { roll, testId: 'panel-percent', className: 'rc' }),
    amount: [element(document, 'span', { className: 'won', testId: 'panel-won' }, [`${state.won}원`])],
    note: compared,
    actions: [fill, state.copy === null ? null : copyButton(document, state.copy, state.copied, '금액 복사', fill === null, act.copy)],
  });
}

/** 불러오는 중에도 값 판과 같은 자리를 지킨다. 값이 오면 글자만 채워진다. */
export function loadingCard(document: Document, view: PanelView, message: string): HTMLElement {
  return hero(document, {
    tone: 'blue',
    firmName: view.firmName,
    label: ADVICE_LABEL,
    big: element(document, 'p', { className: 'v' }, [skeleton(document, '88.888%')]),
    amount: [skeleton(document, '3,500,000원')],
    note: note(document, [hidden(document, message)], 'panel-loading'),
    actions: [element(document, 'span', { className: 'go sk' })],
  });
}
