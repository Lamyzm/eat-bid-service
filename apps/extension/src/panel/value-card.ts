/**
 * @module 책임: eatbid 값이 있는 공고의 맨 위 판(큰 %, 원 보조 줄, 이번 달 선정이나 넣은 뒤 대조를 담는 흰 칸, 넣기와 복사 단추, 만료 표지)과 불러오는
 * 중의 같은 판을 그린다. 넣기를 켤지와 넣은 뒤 판정은 judge(`amount-fill`·`panel-body`)가 정하고, 여기서는 그 결과를 글과 단추로 옮긴다.
 */
import { VALUE_MODEL_SELECTED_LABEL } from '@eatbid/state-words';

import type { FillResult } from '../judge/amount-fill';
import type { FillOrder, PanelBody } from '../judge/panel-body';
import type { PanelView } from '../judge/panel-view';
import { formatWon } from '../judge/value-format';
import { valueGap } from '../judge/value-gap';
import { button, element, type Children } from './dom';
import { big, caption, firmTitle, hero, skeleton, slot, slotLines } from './hero';
import { passEnding, type OpenHelp } from './state-card';

type ValueBody = Extract<PanelBody, { kind: 'value' }>;

export interface ValueActions {
  /** 사용자가 금액 칸에 넣기를 눌렀다(ADR 0077 조건 1). 패널이 스스로 부르지 않는다. */
  fill(order: FillOrder): void;
  copy(text: string): void;
  openHelp: OpenHelp;
}

/** 넣기 단추와 결과 글을 잇는 id다. 다시 그린 뒤 초점이 단추로 돌아올 때 결과가 함께 읽힌다. */
const FILL_NOTE_ID = 'panel-fill-note';

/**
 * 넣은 뒤 eaT 칸을 다시 읽은 대조다(ADR 0077 조건 4). 원 단위로 1원이라도 다르면 얼마나 다른지 말한다. 칸을 읽지 못했으면(다른 공고로 옮김, 칸이
 * 비었음) null이다 — 모르는 칸을 0원으로 보이면 사장님은 칸이 비었다고 읽는다(AGENTS 3).
 */
function comparison(document: Document, state: ValueBody, result: FillResult): Children | null {
  if (result.state === 'failed') return slotLines(document, ['넣지 못했어요'], 'eaT 금액 칸을 확인해 주세요');
  const { fieldAmount, fieldRate } = result;
  if (fieldAmount === null || state.copy === null) return null;
  const amount = element(document, 'span', { testId: 'panel-field' }, [`${formatWon(fieldAmount)}원`]);
  if (result.state === 'filled') return slotLines(document, ['eaT 금액 칸 ', amount], 'eatbid 값과 같아요');
  const rate = fieldRate === null ? null : element(document, 'span', { testId: 'panel-field-rate' }, [`${fieldRate}%`]);
  const gap = valueGap({ rate: fieldRate ?? state.percent, amount: fieldAmount }, { rate: state.percent, amount: state.copy });
  const words = gap.side === 'same'
    // 칸의 금액은 같은데 화면 글자나 투찰률 표시가 다르다. 금액이 같다고만 하면 사장님이 다른 표시를 놓친다.
    ? 'eaT 화면 표시가 달라요. 칸을 확인해 주세요'
    : `eatbid 값보다 ${gap.points === null ? '' : `${gap.points}, `}${gap.won} ${gap.side === 'above' ? '높아요' : '낮아요'}`;
  return slotLines(document, rate === null ? ['eaT 금액 칸 ', amount] : ['eaT 금액 칸 ', rate, ' ', amount], words);
}

function selection(document: Document, state: ValueBody): Children | null {
  if (state.models === null) return null;
  const name = element(document, 'span', { testId: 'panel-selected-model' }, [state.models.selectedName]);
  return slotLines(document, [`${VALUE_MODEL_SELECTED_LABEL} `, name], state.models.reasonText);
}

/** 누르기 전에는 이번 달 선정, 누른 뒤에는 대조다. 같은 높이를 지켜 누르던 단추가 밀리지 않는다. */
function valueSlot(document: Document, state: ValueBody): HTMLElement {
  const compared = state.result === null ? null : comparison(document, state, state.result);
  const node = slot(document, compared ?? selection(document, state) ?? [], compared === null ? 'panel-selection' : 'panel-compare', compared === null ? '' : 'fade');
  if (node.childNodes.length === 0) node.classList.add('none');
  node.id = FILL_NOTE_ID;
  node.setAttribute('role', 'status');
  if (state.result !== null) node.dataset.result = state.result.state;
  return node;
}

const COPY_LABEL = { done: '복사됨', failed: '복사 실패' } as const;

/** 업체 이름이 이보다 길면 넣기 단추를 두 줄로 쓴다. 이름은 말줄임해도 `금액 칸에 넣기`는 늘 다 보인다. */
const ONE_LINE_NAME = 8;

/**
 * 넣기 단추 글에는 업체 이름을 늘 붙인다. 누르는 손 밑에 어느 사업장 값인지 있어야 업체를 헷갈려 넣는 사고를 막는다(#281 사장님 판정 2). 넣기를 켤
 * 조건(ADR 0077 조건 2·5)이 안 맞으면 넣기 단추를 그리지 않고 복사만 주 단추로 둔다. 칸이 eatbid 값과 같으면 넣기를 흐리게 두고, 다르면 다시 누를
 * 수 있게 검정 그대로 둔다.
 */
function actions(document: Document, firmName: string | null, state: ValueBody, act: ValueActions): Children {
  const { fill, copy } = state;
  const buttons: HTMLButtonElement[] = [];
  if (fill !== null) {
    const same = state.result?.state === 'filled';
    const long = (firmName?.length ?? 0) > ONE_LINE_NAME;
    const press = button(
      document,
      [
        firmName === null ? null : element(document, 'span', {}, [firmName]),
        // flex 안의 빈칸 글자는 그려지지 않는다. 읽는 이름에만 띄어쓰기를 남긴다.
        firmName === null ? null : ' ',
        element(document, 'b', {}, ['금액 칸에 넣기']),
      ],
      () => act.fill(fill),
      `${same ? 'grow' : 'pri'}${long ? ' two' : ''}`,
      'panel-fill',
    );
    if (state.result !== null) press.setAttribute('aria-describedby', FILL_NOTE_ID);
    buttons.push(press);
  }
  if (copy !== null) {
    // 결과는 누른 단추의 글로 알린다. 단추 폭은 정해져 있어 글이 바뀌어도 옆 넣기 단추가 밀리지 않는다.
    const label = state.copied === null ? '금액 복사' : COPY_LABEL[state.copied];
    const press = button(document, [label], () => act.copy(copy), fill === null ? 'pri' : 'copy', 'panel-copy');
    // 실패 글은 다시 누를 때까지 남는다. 글만 읽으면 무엇을 하는 단추인지 모르므로 읽는 이름에는 동작을 붙인다.
    if (state.copied === 'failed') press.setAttribute('aria-label', `${label}, 다시 복사`);
    buttons.push(press);
  }
  return buttons;
}

/** eatbid 값 판이다. %가 주 표시이며 원 금액은 보조 줄이다(ADR 0074). */
export function valueCard(document: Document, view: PanelView, state: ValueBody, act: ValueActions, roll: boolean): HTMLElement {
  return hero(document, {
    tone: 'teal',
    testId: 'panel-value',
    title: firmTitle(document, view.firmName, 'eatbid 값'),
    tag: state.passEnding === null ? null : passEnding(document, state.passEnding, view.today, act.openHelp),
    body: [
      big(document, state.percent, '%', { roll, testId: 'panel-percent' }),
      caption(document, ['기초금액 대비, ', element(document, 'span', { testId: 'panel-won' }, [`${state.won}원`])]),
      valueSlot(document, state),
    ],
    actions: actions(document, view.firmName, state, act),
  });
}

/** 불러오는 중에도 값 판과 같은 자리를 지킨다. 값이 오면 글자만 채워진다. */
export function loadingCard(document: Document, view: PanelView, message: string): HTMLElement {
  const status = element(document, 'span', { className: 'sr', testId: 'panel-message' }, [message]);
  status.setAttribute('role', 'status');
  return hero(document, {
    tone: 'teal',
    title: firmTitle(document, view.firmName, 'eatbid 값'),
    body: [
      element(document, 'p', { className: 'big' }, [skeleton(document, '88.888%')]),
      caption(document, [skeleton(document, '기초금액 대비, 3,500,000원')]),
      slot(document, [status], 'panel-loading'),
    ],
    actions: [element(document, 'span', { className: 'btn grow sk' })],
  });
}
