/**
 * @module 책임: 이 공고에 넣은 내 사업장 칸을 그린다 — 접으면 수와 작은 칸, 펼치면 사업장 이름마다 `넣음`. 다른 사업장이 얼마를 넣었는지는 여기에 오지
 * 않는다(PDR-0047 결정 2).
 */
import type { EnteredFirm, EnteredFirms } from '../judge/entered-firms';
import { element, hidden, icon, type Children } from './dom';
import { section, waitingLine, type Expansion } from './section';

type Known = Extract<EnteredFirms, { state: 'known' }>;

/** 이 수까지는 넣은 사업장의 이름이 한 줄에 들어간다. 넘으면 작은 칸으로 줄인다. */
const NAMED = 3;
/** 이 수까지는 한 줄에 한 곳씩 놓아도 다 보인다. */
const ONE_COLUMN = 5;
/** 이 수까지는 두 칸씩 `넣음` 글자를 붙인다. 넘으면 세 칸씩 놓고 표지로 바꾼다. */
const TWO_COLUMNS = 10;

const nameList = ({ firms }: Known): string => firms.filter((firm) => firm.entered).map((firm) => firm.name).join(', ');

function squares(document: Document, firms: readonly EnteredFirm[]): HTMLElement {
  const node = element(document, 'span', { className: 'sg' }, firms.map((firm) => element(document, 'i', { className: [firm.entered ? 'in' : '', firm.me ? 'me' : ''].join(' ').trim() })));
  node.setAttribute('aria-hidden', 'true');
  return node;
}

function mark(document: Document, firm: EnteredFirm, tight: boolean): Children {
  if (tight) return [firm.entered ? icon(document, 'check', 16) : null, hidden(document, [firm.entered ? '넣음' : '', firm.me ? '지금 로그인' : ''].filter((word) => word !== '').join(', '))];
  if (firm.entered) return ['넣음', firm.me ? hidden(document, ', 지금 로그인') : null];
  return firm.me ? ['지금 로그인'] : [];
}

function grid(document: Document, firms: readonly EnteredFirm[]): HTMLElement {
  const tight = firms.length > TWO_COLUMNS;
  const list = element(document, 'ul', { className: `fg${tight ? ' sm' : firms.length <= ONE_COLUMN ? ' few' : ''}`, testId: 'panel-firm-list' }, firms.map((firm) => {
    const name = element(document, 'b', {}, [firm.name]);
    name.title = firm.name;
    return element(document, 'li', { className: [firm.me ? 'me' : '', firm.entered ? 'in' : ''].join(' ').trim() }, [name, element(document, 'span', {}, mark(document, firm, tight))]);
  }));
  return element(document, 'div', { className: 'scroll' }, [list]);
}

export function firmsSection(document: Document, firms: EnteredFirms, expansion: Expansion): HTMLElement {
  if (firms.state === 'pending') {
    return section(document, { id: 'firms', tone: 'sky', className: 'fl', title: ['사업장'], name: '넣은 사업장', body: [waitingLine(document, '사업장 이름')], expansion: null });
  }
  const { count, firms: all } = firms;
  const title = expansion.open
    ? `사업장 ${all.length}곳${count > 0 ? `, 넣음 ${count}곳` : ''}`
    : count > 0 ? `넣음 ${count}곳` : `사업장 ${all.length}곳`;
  const body = expansion.open ? grid(document, all) : all.length <= NAMED ? element(document, 'p', {}, [nameList(firms)]) : squares(document, all);
  return section(document, { id: 'firms', tone: 'sky', className: expansion.open ? 'ff' : 'fl', title: [title], name: '넣은 사업장', body: [body], expansion });
}
