/**
 * @module 책임: 자리 화면 주소의 검색 값 두 개를 nuqs parser로 읽는다 — 고객 화면에서 고르고 들어온 고객(`customer`)과 그때 함께 찾을 지역(`area`)이다.
 * 이름을 만드는 곳은 `routing/admin`의 `buildSeatRoute`다.
 *
 * 찾는 글, 시도, 빈 지역 보기는 주소에 두지 않는다. 화면을 여는 동안에만 쓰는 상태다.
 */
import { createParser } from 'nuqs/server';

/** 선행 0 없는 양의 정수 글자만 받는다(ADR 0018). 아니면 고르지 않은 것과 같다. */
const parseAsId = createParser({
  parse: (value) => (/^[1-9]\d{0,18}$/u.test(value) ? value : null),
  serialize: (value: string) => value
});

export const seatSearchParsers = { customer: parseAsId, area: parseAsId };
