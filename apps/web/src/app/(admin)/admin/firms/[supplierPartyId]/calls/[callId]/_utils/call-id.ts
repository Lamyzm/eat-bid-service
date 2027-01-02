/** @module 책임: 주소의 통화 번호가 내부 번호의 꼴인지 본다. 꼴이 다르면 없는 통화라 서버에 묻지 않는다(ADR 0018, #1693). */
const CALL_ID = /^[1-9]\d{0,18}$/u;

export function isCallId(text: string): boolean {
  return CALL_ID.test(text);
}
