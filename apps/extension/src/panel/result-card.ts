/**
 * @module 책임: 넣었거나 마감된 공고의 맨 위 판(내 값, 마감된 공고의 eatbid 값, 개찰 결과와 점 셋을 찍은 가로 선)의 DOM을 그린다. 숫자와 글, 점의 자리는
 * judge(`notice-outcome`·`result-track`)가 정한다.
 */
import type { ClosedBody, MineBody, ResultBody } from '../judge/notice-outcome';
import type { PanelView } from '../judge/panel-view';
import type { ResultTrack, TrackPoint } from '../judge/result-track';
import { element, type Children } from './dom';
import { big, caption, firmTitle, hero, slot, slotLines, tag } from './hero';

/** 두 판 모두 넣기 단추가 없고, 사이트에서 이 공고를 보는 단추가 그 자리를 쓴다. */
export function mineCard(document: Document, view: PanelView, state: MineBody, site: HTMLElement | null, roll: boolean): HTMLElement {
  const { versus } = state;
  return hero(document, {
    tone: 'blue',
    title: firmTitle(document, view.firmName, '내 값'),
    tag: tag(document, state.tag),
    body: [
      big(document, state.percent, '%', { roll }),
      caption(document, [`기초금액 대비, ${state.won}원`], 'panel-caption'),
      versus === null ? null : slot(document, slotLines(document, [versus.title], versus.gap), 'panel-versus'),
    ],
    actions: [site],
  });
}

export function closedCard(document: Document, view: PanelView, state: ClosedBody, site: HTMLElement | null, roll: boolean): HTMLElement {
  return hero(document, {
    tone: 'teal',
    title: firmTitle(document, view.firmName, state.label),
    tag: tag(document, '명단 나오기 전'),
    body: [big(document, state.percent, '%', { roll }), caption(document, [`기초금액 대비, ${state.won}원`], 'panel-caption')],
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
    const floor = element(document, 'span', { className: 'fl' });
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
    title: firmTitle(document, view.firmName, null),
    tag: state.tag === null ? null : tag(document, state.tag.text, state.tag.won ? 'won' : ''),
    body: [
      big(document, state.big.text, state.big.unit, { roll: roll && state.big.unit !== null }),
      state.caption === null ? null : caption(document, [state.caption], 'panel-caption'),
      state.track === null ? null : slot(document, track(document, state.track), 'panel-result'),
    ],
    actions: [site],
  });
}

export function cancelledCard(document: Document, view: PanelView, site: HTMLElement | null): HTMLElement {
  return hero(document, {
    tone: 'grey',
    title: firmTitle(document, view.firmName, null),
    body: [big(document, '공고취소', null)],
    actions: [site],
  });
}
