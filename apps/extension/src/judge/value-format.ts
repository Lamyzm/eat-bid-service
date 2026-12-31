/**
 * @module 책임: 서버가 보낸 원 금액 글자를 패널에 보일 글자로 바꾸는 표기 규칙을 소유한다(ADR 0074). 여러 칸이 같은 규칙을 써서 같은 금액이 두
 * 자리에서 다르게 보이지 않게 한다. %는 value-gap이 맡는다.
 */
/** 금액은 원 단위 올림이라 소수가 늘 .00이다. 혹시 남으면 자르지 않고 보인다. */
export function formatWon(amountText: string): string {
  const [whole = '', fraction = ''] = amountText.split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/gu, ',');
  return /^0*$/u.test(fraction) ? grouped : `${grouped}.${fraction}`;
}
