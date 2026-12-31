/**
 * @module 책임: 넣었거나 마감된 공고의 맨 위 판(넣은 값, 마감된 공고의 추천, 개찰 결과와 점을 찍은 가로 선)의 DOM을 그린다. 숫자와 글, 점의 자리는
 * judge(`notice-outcome`·`result-track`)가 정한다.
 */
import type { ClosedBody, MineAdvice, MineBody, ResultBody } from '../judge/notice-outcome';
import type { PanelView } from '../judge/panel-view';
import type { ResultTrack, TrackPoint } from '../judge/result-track';
import { element, type Children } from './dom';
import { figureText, hero, note, tag, word } from './hero';
import { ADVICE_LABEL, copyButton, type ValueActions } from './value-card';

/** 넣은 값 아래의 추천 한 줄이다. */
function adviceLine(document: Document, advice: MineAdvice | null): Children {
  switch (advice?.state) {
    case 'same': return ['추천과 같은 값'];
    case 'value': return [element(document, 'span', { className: 'rc' }, ['추천 ', element(document, 'b', {}, [`${advice.percent}%`]), ` ${advice.won}원`])];
    case 'missing': return [advice.reason];
    default: return [];
  }
}

/** 이미 넣은 공고에는 넣기 단추가 없고, 사이트에서 이 공고를 보는 단추가 그 자리를 쓴다. */
export function mineCard(document: Document, view: PanelView, state: MineBody, site: HTMLElement | null, copy: ValueActions['copy'], roll: boolean): HTMLElement {
  const { entered, advice } = state;
  return hero(document, {
    tone: 'blue',
    firmName: view.firmName,
    label: entered === null ? null : '넣은 값',
    big: entered === null ? word(document, '넣음') : figureText(document, entered.percent, '%', { roll }),
    amount: entered === null ? [element(document, 'span', {}, ['넣은 금액 모름'])] : [`${entered.won}원`],
    note: note(document, adviceLine(document, advice), 'panel-advice'),
    actions: [site, state.copy === null ? null : copyButton(document, state.copy, state.copied, advice?.state === 'same' ? '금액 복사' : '추천 복사', site === null, copy)],
  });
}

export function closedCard(document: Document, view: PanelView, state: ClosedBody, site: HTMLElement | null, roll: boolean): HTMLElement {
  return hero(document, {
    tone: 'blue',
    firmName: view.firmName,
    label: ADVICE_LABEL,
    big: figureText(document, state.percent, '%', { roll, className: 'rc' }),
    amount: [`${state.won}원`],
    note: note(document, []),
    actions: [site],
  });
}

function mark(document: Document, point: TrackPoint): HTMLElement {
  const name = element(document, 'em', {}, [
    element(document, 'span', { className: 'nm' }, [point.name]),
    point.suffix === null ? null : ` ${point.suffix}`,
  ]);
  const label = element(document, 'span', { className: 'lb' }, [name, ' ', element(document, 'b', {}, [`${point.percent}%`])]);
  // 이름표를 점의 자리만큼 왼쪽으로 옮긴다. 왼쪽 끝 점은 오른쪽으로, 오른쪽 끝 점은 왼쪽으로 펴져 칸 밖으로 나가지 않는다.
  label.style.transform = `translateX(-${point.at}%)`;
  const node = element(document, 'span', { className: `pt ${point.role} ${point.above ? 'up' : 'dn'}` }, [label]);
  node.style.left = `${point.at}%`;
  return node;
}

function track(document: Document, state: ResultTrack): Children {
  const title = element(document, 'p', { className: 'vd' }, [
    element(document, 'b', { testId: 'panel-verdict' }, [state.title]),
    state.floor === null ? null : element(document, 'span', {}, [`하한 ${state.floor.percent}%`]),
  ]);
  if (state.points.length === 0) return [title];
  const line = element(document, 'div', { className: 'trk', testId: 'panel-track' }, [element(document, 'span', { className: 'ax' })]);
  if (state.floor !== null) {
    const floor = element(document, 'span', { className: 'low' });
    floor.style.left = `${state.floor.at}%`;
    line.append(floor);
  }
  line.append(...state.points.map((point) => mark(document, point)));
  // 점과 이름표의 자리는 눈으로만 뜻이 있다. 읽는 도구에는 이름과 값을 차례로 준다.
  line.setAttribute('role', 'img');
  line.setAttribute('aria-label', state.points.map((point) => [point.name, point.suffix, `${point.percent}%`].filter((part) => part !== null).join(' ')).join(', '));
  return [title, line];
}

export function resultCard(document: Document, view: PanelView, state: ResultBody, site: HTMLElement | null, roll: boolean): HTMLElement {
  return hero(document, {
    tone: state.tone,
    firmName: view.firmName,
    label: null,
    tag: state.tag === null ? null : tag(document, state.tag.text, state.tag.won ? 'won' : ''),
    big: state.big.unit === null ? word(document, state.big.text) : figureText(document, state.big.text, state.big.unit, { roll }),
    amount: state.caption === null ? [] : [element(document, 'span', {}, [state.caption])],
    note: state.track === null ? note(document, []) : element(document, 'div', { className: 'slot', testId: 'panel-result' }, track(document, state.track)),
    actions: [site],
  });
}

export function cancelledCard(document: Document, view: PanelView, site: HTMLElement | null): HTMLElement {
  return hero(document, { tone: 'grey', firmName: view.firmName, label: null, big: word(document, '공고취소'), amount: [], note: note(document, []), actions: [site] });
}
