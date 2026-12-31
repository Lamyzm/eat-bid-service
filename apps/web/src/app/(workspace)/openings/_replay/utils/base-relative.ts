/**
 * @module 책임: 명단의 투찰률(예정가격 대비 %)을 화면이 쓰는 기초금액 대비 %로 바꾼다. 하루 그림의 값과 같은 숫자가 나오도록 서버의
 * `baseRelativeOf`와 같은 순서로 셈한다(ADR 0074).
 */
import { scaledText, sumAtScale } from '@/shared/lib/decimal-sum';

import type { Won } from './won';

const BID_RATE_SCALE = 3;
const BASE_RATE_SCALE = 4;

/** 투찰률 × 예정가격 ÷ 기초금액이다. 소수 넷째 자리에서 반올림한다. */
export function baseRelative(bidRate: string, planned: Won, base: Won): string {
  const two = BigInt(2);
  const numerator = sumAtScale([bidRate], BID_RATE_SCALE) * planned * BigInt(10);
  // 1,000%가 넘는 값에도 쉼표가 들어가면 안 된다. 뒤에서 수로 읽는다.
  return scaledText((numerator * two + base) / (base * two), BASE_RATE_SCALE).replaceAll(',', '');
}

/** 투찰률이 가리키는 금액이다. 금액을 관측하지 못한 업체를 줄 세울 때만 쓰고 화면에 내지 않는다. */
export function wonAtRate(bidRate: string, planned: Won): Won {
  return (sumAtScale([bidRate], BID_RATE_SCALE) * planned) / BigInt(100_000);
}
