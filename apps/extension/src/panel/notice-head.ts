/** @module 책임: 공고 화면 맨 위의 학교 이름, 마감까지 남은 시간, 품목·하한율·기초금액 한 줄을 그린다. 글은 judge의 `notice-facts`가 정한다. */
import type { NoticeFacts } from '../judge/notice-facts';
import { element } from './dom';

export function noticeHead(document: Document, notice: NoticeFacts): HTMLElement {
  const name = element(document, 'h1', { testId: 'panel-notice' }, [notice.name]);
  name.title = notice.hint;
  const { status } = notice;
  const left = status === null ? null : element(document, 'span', { className: 'lf', testId: 'panel-left' }, status.lead === null ? [status.strong] : [`${status.lead} `, element(document, 'b', {}, [status.strong])]);
  if (left !== null && notice.closes !== null) left.title = notice.closes;
  return element(document, 'header', { className: 'hd' }, [name, left, element(document, 'p', { testId: 'panel-facts' }, [notice.details.join(', ')])]);
}
