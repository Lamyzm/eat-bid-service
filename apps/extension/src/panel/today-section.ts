/**
 * @module 책임: 공고를 열지 않은 화면의 `오늘 넣을 공고` 목록을 그린다(PDR-0047 결정 5). 줄을 누르면 사이트의 그 공고 상세를 연다. 추천 값은 적지 않는다.
 */
import { CUSTOMER_STATES, customerStateCopy } from '@eatbid/state-words';

import type { TodayNotices, TodayRow } from '../judge/today-notices';
import { button, element, type Children } from './dom';
import type { PanelActions } from './panel-actions';
import { section, waitingLine } from './section';

function row(document: Document, { auctionId, time, school, status }: TodayRow, open: PanelActions['openAuction']): HTMLElement {
  const name = element(document, 'b', {}, [school]);
  name.title = school;
  return element(document, 'li', {}, [
    button(document, [element(document, 'time', {}, [time]), ' ', name, ' ', element(document, 'span', {}, [status ?? ''])], () => open(auctionId), '', `panel-today-${auctionId}`),
  ]);
}

function body(document: Document, today: TodayNotices, act: PanelActions): Children {
  switch (today.state) {
    case 'pending': return [waitingLine(document, '10:00 가온중학교')];
    case 'failed': {
      const copy = customerStateCopy('block.read-failed', { subject: '오늘 넣을 공고' });
      return [element(document, 'p', { className: 'none' }, [copy.title]), button(document, [CUSTOMER_STATES['block.read-failed'].actions[0]?.label ?? ''], act.retry, 'cp', 'panel-today-retry')];
    }
    case 'known':
      if (today.rows.length === 0) return [element(document, 'p', { className: 'none' }, ['오늘 넣을 공고가 없어요'])];
      return [element(document, 'ul', { className: 'tl scroll', testId: 'panel-today-list' }, today.rows.map((notice) => row(document, notice, act.openAuction)))];
  }
}

export function todaySection(document: Document, today: TodayNotices, act: PanelActions): HTMLElement {
  const total = today.state === 'known' && today.rows.length > 0 ? today.total : null;
  return section(document, {
    id: 'today', tone: 'sky', className: 'td', name: '오늘 넣을 공고', expansion: null,
    title: ['오늘 넣을 공고', total === null ? null : ' ', total === null ? null : element(document, 'b', {}, [`${total}건`])],
    body: body(document, today, act),
  });
}
