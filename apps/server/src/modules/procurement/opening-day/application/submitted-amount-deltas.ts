/**
 * @module 책임: 한 공고에 넣은 금액 전부를 낮은 순 차이로 묶은 글의 의미와 꼴을 소유한다(ADR 0134 결정 3).
 */
declare const submittedAmountDeltasBrand: unique symbol;

/**
 * 원(KRW) 단위다. 첫 값은 가장 낮은 금액, 다음부터는 앞 값과의 차이이고 쉼표로 잇는다(`"9012000,1500,0,320"`). 관측한 금액이 없으면 빈 글이다.
 *
 * 줄마다 `Money`를 만들지 않고 글 하나로 계층을 건너는 까닭: 가장 많은 날은 13만 줄이라 객체로 바꾸는 데만 0.6초 동안 서버가 멈춘다(ADR 0134
 * 실측). 묶는 셈은 PostgreSQL이 정확한 numeric으로 한다.
 */
export type SubmittedAmountDeltas = string & { readonly [submittedAmountDeltasBrand]: "SubmittedAmountDeltas" };

const PATTERN = /^(?:[0-9]+(?:\.[0-9]{1,2})?(?:,[0-9]+(?:\.[0-9]{1,2})?)*)?$/;

export function submittedAmountDeltas(value: string): SubmittedAmountDeltas {
  if (!PATTERN.test(value)) throw new RangeError("넣은 금액의 차이 글이 계약 밖 꼴이다");
  return value as SubmittedAmountDeltas;
}
