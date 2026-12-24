/**
 * @module 책임: 공고 하나에 넣은 값들을 하한과의 거리로 묶은 글의 의미와 꼴을 소유한다(ADR 0134 결정 3).
 */
declare const floorGapPointsBrand: unique symbol;

/**
 * 하한의 한쪽에 있는 넣은 값들이다. 단위는 기초금액 대비 0.001%p이고, 첫 값은 하한과의 거리, 다음부터는 앞 값과의 차이다(`"0,3,12,85"`).
 * 같은 칸의 값은 하나로 줄였으므로 개수가 업체 수가 아니다. 점이 없으면 빈 글이다.
 *
 * 줄마다 값 객체를 만들지 않고 글 하나로 계층을 건너는 까닭: 가장 많은 날은 13만 줄이라 객체로 바꾸는 데만 0.6초 동안 서버가 멈춘다(ADR 0134
 * 실측). 거리는 PostgreSQL이 정확한 numeric으로 셈한다.
 */
export type FloorGapPoints = string & { readonly [floorGapPointsBrand]: "FloorGapPoints" };

const PATTERN = /^(?:[0-9]+(?:,[1-9][0-9]*)*)?$/;

export function floorGapPoints(value: string): FloorGapPoints {
  if (!PATTERN.test(value)) throw new RangeError("하한과의 거리 글이 계약 밖 꼴이다");
  return value as FloorGapPoints;
}
