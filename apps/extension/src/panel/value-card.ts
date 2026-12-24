/**
 * @module 책임: 맨 위 eatbid 값 판(사업장 제목·파랑 32 %·원 보조 줄·이번 달 선정 상자·넣은 뒤 대조 한 줄·넣기와 복사 단추·만료 표지)의 DOM을
 * 그린다.
 * 넣기를 켤지와 넣은 뒤 판정은 judge(`amount-fill`·`panel-view`)가 정하고, 여기서는 그 결과를 부품판 꼴로 옮긴다(#967 B안).
 */
import type { FieldComparison, FillResult } from '../judge/amount-fill';
import { formatWon, type FillOrder, type PanelBody, type PanelView } from '../judge/panel-view';
import { button, element, type Children } from './dom';
import { selectionBox } from './models-card';
import { firmTitle, passEnding, type OpenHelp } from './state-card';

type ValueBody = Extract<PanelBody, { kind: 'value' }>;

export interface ValueActions {
  /** 사용자가 금액 칸에 넣기를 눌렀다(ADR 0077 조건 1). 패널이 스스로 부르지 않는다. */
  fill(order: FillOrder): void;
  copy(text: string): void;
  openHelp: OpenHelp;
}

/**
 * 넣기 단추 글에는 업체 이름을 늘 붙인다. 누르는 손 밑에 어느 사업장 값인지 있어야 업체를 헷갈려 넣는 사고를 크기가 아니라 구조로
 * 막는다(#281 사장님 판정 2). 이름이 길면 이름 쪽만 말줄임하고 동작 말은 늘 다 보인다.
 */
function labelled(document: Document, firmName: string | null, action: string): Children {
  return [
    firmName === null ? null : element(document, 'span', { className: 'bn' }, [firmName]),
    // flex 안의 빈칸 글자는 그려지지 않는다. 읽는 이름("해들푸드 금액 칸에 넣기")에만 띄어쓰기를 남긴다.
    firmName === null ? null : ' ',
    element(document, 'span', { className: 'bl' }, [action]),
  ];
}

/**
 * 넣은 뒤 줄 앞 모양 `넣음`이다(빈 원 + 화살촉, 회색). 파랑 체크는 사이트에서 내 사업장이 딴 줄(`낙찰`) 전용이라 쓰지 않는다(#967 §9 리뷰).
 */
function enteredGlyph(document: Document): SVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('class', 'gl');
  svg.setAttribute('aria-hidden', 'true');
  const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  circle.setAttribute('cx', '8');
  circle.setAttribute('cy', '8');
  circle.setAttribute('r', '6.25');
  const head = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  head.setAttribute('d', 'M6.8 5.2 9.6 8l-2.8 2.8');
  for (const part of [circle, head]) {
    part.setAttribute('fill', 'none');
    part.setAttribute('stroke', 'currentColor');
    part.setAttribute('stroke-width', '1.5');
    part.setAttribute('stroke-linecap', 'round');
    part.setAttribute('stroke-linejoin', 'round');
  }
  svg.append(circle, head);
  return svg;
}

/**
 * 넣은 뒤 eaT 칸을 다시 읽은 대조 한 줄이다(ADR 0077 조건 4). 원 단위로 1원이라도 다르면 다르게 넣음이다(ui-words). 칸을 읽지 못했으면
 * (다른 공고로 옮김, 칸을 못 찾음) 줄을 그리지 않는다 — 모르는 칸을 0원으로 보이면 사장님은 칸이 비었다고 읽는다(AGENTS 3).
 * 같게 넣었으면 판정 말 하나만 둔다 — 칸의 %·원은 바로 위 값과 같아 되풀이일 뿐이다(총괄 판단). 다르게 넣었을 때만 eaT 칸의 %·원을
 * 함께 보인다.
 */
function compared(document: Document, result: FieldComparison): HTMLElement | null {
  if (result.fieldAmount === null) return null;
  const filled = result.state === 'filled';
  return element(document, 'p', { className: 'cmp', testId: 'panel-compare' }, [
    enteredGlyph(document),
    element(document, 'span', { className: 'tag', testId: 'panel-fill-tag' }, [filled ? 'eatbid 값과 같게 넣음' : 'eatbid 값과 다르게 넣음']),
    // %와 원은 한 묶음으로 줄바꿈한다. 원만 혼자 다음 줄로 떨어지면 어느 %의 금액인지 끊겨 읽힌다.
    filled ? null : element(document, 'span', { className: 'amt' }, [
      'eaT 칸',
      result.fieldRate === null ? null : element(document, 'b', { testId: 'panel-field-rate' }, [`${result.fieldRate}%`]),
      element(document, 'span', { testId: 'panel-field' }, [`${formatWon(result.fieldAmount)}원`]),
    ]),
  ]);
}

/** 넣기 단추와 결과 글을 잇는 id다. 다시 그린 뒤 초점이 단추로 돌아올 때 결과가 함께 읽힌다. */
const FILL_NOTE_ID = 'panel-fill-note';

/** 넣기 결과의 글이다. 누르지 않았으면 비운다. */
function fillNoteText(document: Document, result: FillResult | null): HTMLElement | null {
  if (result === null) return null;
  if (result.state !== 'failed') return compared(document, result);
  return element(document, 'p', { className: 'cmp', testId: 'panel-fill-failed' }, [
    element(document, 'span', { className: 'tag' }, ['넣지 못했어요. eaT 금액 칸을 확인해 주세요']),
  ]);
}

/**
 * 넣기 결과의 자리다. 누르기 전에도 같은 높이로 비워 두고 단추 아래에 둔다 — 결과가 뜰 때 누르던 단추와 아래 확인표가 밀리지 않는다.
 */
function fillNote(document: Document, result: FillResult | null): HTMLElement {
  const note = element(document, 'div', { className: 'note' }, [fillNoteText(document, result)]);
  note.id = FILL_NOTE_ID;
  note.setAttribute('role', 'status');
  return note;
}

const COPY_LABEL = { done: '복사됨', failed: '복사 실패' } as const;

/**
 * 금액 칸에 넣기와 복사다. 넣기를 켤 조건(ADR 0077 조건 2·5)이 안 맞으면(금액 칸 없는 화면·마감·단가계약·기초가격 다름) 넣기 단추를
 * 그리지 않고 복사만 주 단추로 둔다. 넣은 뒤에는 넣기가 회색 `다시 넣기`가 된다 — 사장님이 고친 값을 되돌리라고 밀지 않는다(#281 영업 판정 2).
 */
function actions(document: Document, firmName: string | null, state: ValueBody, act: ValueActions): HTMLElement | null {
  const fill = state.fill;
  const copy = state.copy;
  const buttons: HTMLButtonElement[] = [];
  if (fill !== null) {
    const again = state.result !== null && state.result.state !== 'failed';
    const press = button(
      document,
      labelled(document, firmName, again ? '다시 넣기' : '금액 칸에 넣기'),
      () => act.fill(fill),
      again ? 'grow' : 'pri grow',
      'panel-fill',
    );
    if (state.result !== null) press.setAttribute('aria-describedby', FILL_NOTE_ID);
    buttons.push(press);
  }
  if (copy !== null) {
    // 결과는 누른 단추의 글로 알린다. 단추 폭은 가장 긴 글에 맞춰 두어(panel.css) 옆 넣기 단추가 밀리지 않는다.
    const label = state.copied === null ? '복사' : COPY_LABEL[state.copied];
    const press = button(document, [label], () => act.copy(copy), fill === null ? 'pri grow' : 'copy', 'panel-copy');
    // 실패 글은 다시 누를 때까지 남는다. 글만 읽으면 무엇을 하는 단추인지 모르므로 읽는 이름에는 동작을 붙인다.
    if (state.copied === 'failed') press.setAttribute('aria-label', `${label}, 다시 복사`);
    buttons.push(press);
  }
  if (buttons.length === 0) return null;
  // 업체 이름이 여섯 글자를 넘으면 복사를 아래 줄로 내려 넣기 단추가 폭 전체를 쓴다(시안 19 줄임 규칙).
  const long = (firmName?.length ?? 0) > 6 && fill !== null;
  return element(document, 'div', { className: long ? 'acts col' : 'acts' }, buttons);
}

/** eatbid 값 판이다. %가 주 표시이며 원 금액은 보조 줄이다(ADR 0074). */
export function valueCard(document: Document, view: PanelView, state: ValueBody, act: ValueActions): HTMLElement {
  return element(document, 'section', { className: 'panel vp', testId: 'panel-value' }, [
    firmTitle(document, view.firmName),
    element(document, 'p', { className: 'big', testId: 'panel-percent' }, [
      element(document, 'span', { className: 'n' }, [state.percent]),
      element(document, 'span', { className: 'u' }, ['%']),
    ]),
    element(document, 'p', { className: 'when' }, [
      '기초금액 대비 · ',
      element(document, 'span', { testId: 'panel-won' }, [`${state.won}원`]),
    ]),
    state.models === null ? null : selectionBox(document, state.models),
    actions(document, view.firmName, state, act),
    state.fill === null && state.result === null ? null : fillNote(document, state.result),
    state.passEnding === null ? null : passEnding(document, state.passEnding, view.today, act.openHelp),
  ]);
}
