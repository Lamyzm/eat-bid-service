/**
 * @module 책임: 값 판 안 `이번 달 선정` 상자(모델 이름과 이유)와 확인표 아래 접힌 모델 목록 판(모델마다 이름·설명·이 공고 값·성적)의 DOM을
 * 그린다(#967 B안 §7 결정 1·3, ADR 0124). 글은 judge의 `PanelModels`가 사전에서 골라 오고, 여기서는 사이트 공고 상세 값 판과 같은 꼴로 옮긴다.
 *
 * 목록은 고르는 자리가 아니다(사장님 결정 4). 줄에 넣기·복사·고르기 단추를 두지 않는다 — 넣기와 복사는 위 값 판의 선정 값 하나뿐이다.
 */
import { VALUE_MODEL_SELECTED_LABEL } from '@eatbid/state-words';

import type { PanelModels } from '../judge/panel-view';
import { element } from './dom';

/** 큰 값 바로 아래의 선정 상자다. 이유는 서버가 준 이유 코드를 사전 글로 옮긴 것이다 — 패널이 성적을 세지 않는다(AGENTS 7). */
export function selectionBox(document: Document, models: PanelModels): HTMLElement {
  return element(document, 'div', { className: 'sel', testId: 'panel-selection' }, [
    element(document, 'p', {}, [
      element(document, 'span', { className: 'k' }, [VALUE_MODEL_SELECTED_LABEL]),
      ' ',
      element(document, 'b', { testId: 'panel-selected-model' }, [models.selectedName]),
    ]),
    element(document, 'p', { className: 'why' }, [models.reasonText]),
  ]);
}

/** 이 공고에 그 모델이 값을 못 냈으면 `–`를 보이고, 읽는 이에게는 뜻을 글로 준다 — 기호만으로 뜻을 전하지 않는다. */
function percentOf(document: Document, percent: string | null): HTMLElement {
  // 값 있는 줄과 없는 줄이 읽는 이에게 같은 꼴로 들리게 앞에 `이 공고 값`을 숨은 글로 둔다.
  if (percent !== null) return element(document, 'span', { className: 'pv' }, [element(document, 'span', { className: 'sr' }, ['이 공고 값 ']), `${percent}%`]);
  const none = element(document, 'span', { className: 'pv none' }, []);
  const dash = element(document, 'span', {}, ['–']);
  dash.setAttribute('aria-hidden', 'true');
  none.append(dash, element(document, 'span', { className: 'sr' }, ['이 공고 값 없음']));
  return none;
}

/**
 * 확인표 아래 접힌 모델 목록 판이다. 패널은 사실이 바뀔 때마다 통째로 다시 그리므로 펼침 상태는 조립하는 쪽이 들고 있다가 넘기고(`open`),
 * 사장님이 여닫으면 알린다(`onToggle`) — 읽는 도중에 목록이 접히면 사장님은 무엇이 바뀌었는지 모른다. 여는 줄의 초점이 들고 나는 것도
 * 알린다(`onFocus`). 다시 그린 뒤 초점을 돌려줄지는 조립하는 쪽이 정한다.
 */
export function modelsCard(
  document: Document,
  models: PanelModels,
  open: boolean,
  onToggle: (open: boolean) => void,
  onFocus: (focused: boolean) => void,
): HTMLElement {
  const lines = models.lines.map((line) =>
    element(document, 'li', { testId: 'panel-model-line' }, [
      element(document, 'p', { className: 'hd' }, [
        element(document, 'b', {}, [line.name]),
        line.selected ? element(document, 'span', { className: 'on' }, [VALUE_MODEL_SELECTED_LABEL]) : null,
        percentOf(document, line.percent),
      ]),
      line.description === '' ? null : element(document, 'p', {}, [line.description]),
      element(document, 'p', {}, [line.winsText]),
    ]));
  const summary = element(document, 'summary', { testId: 'panel-models-summary' }, [models.summaryText]);
  const details = element(document, 'details', { testId: 'panel-models' }, [
    summary,
    element(document, 'p', { className: 'basis' }, [models.basisText]),
    element(document, 'ul', {}, lines),
  ]);
  details.open = open;
  details.addEventListener('toggle', () => onToggle(details.open));
  summary.addEventListener('focus', () => onFocus(true));
  summary.addEventListener('blur', () => onFocus(false));
  return element(document, 'section', { className: 'panel mp' }, [details]);
}
