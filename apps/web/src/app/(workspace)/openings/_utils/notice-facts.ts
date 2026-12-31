/** @module 책임: 공고 하나를 소개하는 사실 — 지역, 개찰 시각, 품목, 기초금액, 하한율 — 과 그 차례를 정한다. 하루 화면의 정보 줄과 다시 보기의 제목 줄이 같은 글을 쓴다. */
import type { OpeningNotice } from './opening-notice';

/** 모르는 사실은 뺀다. */
export function noticeFacts({
  place,
  openingTime,
  item,
  baseAmount,
  floorRate
}: OpeningNotice): readonly string[] {
  return [place, `${openingTime} 개찰`, item, `기초금액 ${baseAmount}`, floorRate].filter(
    (fact) => fact !== null
  );
}
