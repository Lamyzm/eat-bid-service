/** @module 책임: 전화할 곳 주소에서 위 칸에 펼친 업체를 읽는 이름과 꼴을 소유한다. 업체 한 곳을 보고 돌아와도 보던 업체가 그대로 펼쳐진다(#1689). */
import { createParser } from 'nuqs/server';

const FIRM_ID = /^[1-9]\d{0,18}$/u;

/** 주소를 손으로 고쳐 없는 값이 되면 고르지 않은 것으로 읽는다. 고르지 않으면 맨 앞 업체다. */
export const parseAsFirmId = createParser({
  parse: (value: string) => (FIRM_ID.test(value) ? value : null),
  serialize: (value: string) => value
});
