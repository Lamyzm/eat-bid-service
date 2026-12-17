/**
 * @module 책임: 서버가 보낸 기초금액 대비 %와 원 금액 글자를 패널에 보일 글자로 바꾸는 표기 규칙을 소유한다(ADR 0074). 값 판과 모델 목록이
 * 같은 규칙을 써서 같은 값이 두 자리에서 다르게 보이지 않게 한다.
 */
/**
 * 소수 끝의 0을 걷되 `minimumFraction` 자리까지는 남긴다. 기초금액 대비 %는 하한 90 공고에서 소수 셋째 자리로 떨어지므로(배수
 * 0.0001 × 90) 시안처럼 89.217로 보이고, 넷째 자리가 0이 아니면 자르지 않는다 — 반올림한 %로 금액을 다시 셈하면 원 단위가 어긋난다.
 */
export function formatPercent(decimalText: string, minimumFraction = 3): string {
  const [whole, fraction = ''] = decimalText.split('.');
  let kept = fraction;
  while (kept.length > minimumFraction && kept.endsWith('0')) kept = kept.slice(0, -1);
  return kept.length === 0 ? `${whole}` : `${whole}.${kept}`;
}

/** 금액은 원 단위 올림이라 소수가 늘 .00이다. 혹시 남으면 자르지 않고 보인다. */
export function formatWon(amountText: string): string {
  const [whole = '', fraction = ''] = amountText.split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/gu, ',');
  return /^0*$/u.test(fraction) ? grouped : `${grouped}.${fraction}`;
}
