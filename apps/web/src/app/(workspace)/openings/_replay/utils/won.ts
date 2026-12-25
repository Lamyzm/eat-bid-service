/**
 * @module 책임: 다시 보기의 원 계산을 맡는다. 계약의 금액 글을 1/100원 정수로 바꿔 차이와 하한 금액을 정확히 구하고, 화면의 원 글로 되돌린다.
 */
import { scaledText, sumAtScale } from '@/shared/lib/decimal-sum';
import { formatWonAmount } from '@/shared/lib/number-format';

/** 1/100원 단위의 금액이다. */
export type Won = bigint;

const MONEY_SCALE = 2;
const RATE_SCALE = 3;
const ONE_WON = BigInt(100);
/** 하한율의 자릿수(10³)와 %(10²)를 함께 되돌린다. */
const RATE_UNIT = BigInt(100_000);

export const toWon = (amount: string): Won => sumAtScale([amount], MONEY_SCALE);

export const wonText = (won: Won): string => formatWonAmount(scaledText(won, MONEY_SCALE));

/** 두 금액의 거리다. 어느 쪽이 큰지는 부르는 쪽이 말한다. */
export const wonGap = (left: Won, right: Won): Won => (left > right ? left - right : right - left);

/** 하한미달이 아닌 가장 낮은 원 금액이다. 서버는 하한율 × 예정가격을 1/100원에서 버린 값보다 낮으면 하한미달로 본다. 같은 값을 원 단위로 올려야 1원이 어긋나지 않는다. */
export function floorWonOf(floorRate: string, planned: Won): Won {
  const floor = (sumAtScale([floorRate], RATE_SCALE) * planned) / RATE_UNIT;
  return ((floor + ONE_WON - BigInt(1)) / ONE_WON) * ONE_WON;
}
