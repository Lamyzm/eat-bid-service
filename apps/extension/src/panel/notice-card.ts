/**
 * @module 책임: 값 판 아래 공고 확인표(학교·공고명과 기초금액·마감·공고번호·하한율 네 칸)와 사이트로 옮겨 가는 글 단추의 DOM을 그린다(#967 B안).
 * 무엇을 끼울지는 judge의 `NoticeFacts`가 정하고, 여기서는 칸 집합을 늘 같게 두고 모르는 칸을 빈칸(`–`)으로 그리기만 한다.
 */
import type { NoticeFacts } from '../judge/notice-facts';
import { chevron, element } from './dom';

/** 칸 전체를 모를 때의 빈칸이다(ui-words 짧게 쓰기 4). */
const BLANK = '–';

function cell(document: Document, label: string, value: string | null, testId: string): HTMLElement {
  return element(document, 'div', {}, [
    element(document, 'dt', {}, [label]),
    element(document, 'dd', { className: 'num', testId }, [value ?? BLANK]),
  ]);
}

/**
 * 제목은 학교, 그 아래 줄은 공고명이다. Server가 공고를 아직 알려 주지 않았으면(로그인 전, 열린 공고에 없음) 학교도 공고명도 모르므로
 * 제목을 `eaT에서 연 공고`로 둔다 — 이 판이 지금 eaT 화면의 공고를 말한다는 사실은 그대로라 네 칸은 같은 자리에 남는다.
 */
export function noticeCard(document: Document, notice: NoticeFacts): HTMLElement {
  const heading = notice.school ?? notice.title ?? 'eaT에서 연 공고';
  const subline = notice.school !== null ? notice.title : null;
  return element(document, 'section', { className: 'panel fp', testId: 'panel-notice' }, [
    element(document, 'h2', { className: 'ttl2', testId: 'panel-notice-head' }, [heading]),
    subline === null ? null : element(document, 'p', { className: 'sub', testId: 'panel-notice-title' }, [subline]),
    element(document, 'dl', { className: 'sum' }, [
      cell(document, '기초금액', notice.baseAmount, 'panel-notice-base'),
      cell(document, '마감', notice.closes, 'panel-notice-closes'),
      cell(document, '공고번호', notice.bidNo, 'panel-notice-bid-no'),
      cell(document, '하한율', notice.floorRate, 'panel-notice-floor'),
    ]),
  ]);
}

/** 패널을 떠나 사이트의 일 화면으로 가는 글 단추다. 넣기 단추와 다투지 않게 회색 글로 둔다. */
export function goLink(document: Document, text: string, testId: string, onClick: () => void): HTMLButtonElement {
  const link = element(document, 'button', { className: 'lnk', testId }, [text, chevron(document)]);
  link.type = 'button';
  link.addEventListener('click', onClick);
  return link;
}
