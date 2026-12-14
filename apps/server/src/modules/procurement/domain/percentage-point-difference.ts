/**
 * @module 책임: 같은 기초금액 축의 두 투찰률 사이 부호 있는 %p 차(내 값 − 낙찰 값, 낙찰 값 − 하한선)의 값 꼴과 정확한 뺄셈을 소유한다.
 *
 * domain 패키지의 비율 값은 모두 부호가 없다(하한율·투찰률). 차는 음수가 정상이라 그 값들을 넓히지 않고 이 꼴을 따로 둔다 — 넓히면
 * 하한율 칸이 음수를 받아들인다(AGENTS 15). 자릿수는 mart numeric(9,4)와 같은 소수 넷째다.
 */
import type { BaseRelativeBidRate } from "@eatbid/domain";

declare const percentagePointDifferenceBrand: unique symbol;

export type PercentagePointDifference = string & { readonly [percentagePointDifferenceBrand]: "PercentagePointDifference" };

const SCALE = 4;
// `-0.0000`은 같은 0을 두 글로 만든다. 공개 계약 `percentagePointDifferenceTextSchema`와 같은 꼴이다.
const PATTERN = /^(?:-(?!0\.0000$))?(?:0|[1-9][0-9]{0,4})\.[0-9]{4}$/;

/** DB나 계산에서 온 글을 차 값으로 닫는다. 꼴이 다르면 반올림하지 않고 끊는다. */
export function percentagePointDifference(text: string): PercentagePointDifference {
  if (!PATTERN.test(text)) throw new RangeError(`%p 차 꼴이 아니다: ${text}`);
  return text as PercentagePointDifference;
}

function tenThousandths(rate: BaseRelativeBidRate): bigint {
  const [whole = "", fraction = ""] = rate.split(".");
  // 넷째 자리보다 긴 값을 잘라 빼면 차가 반올림된 값이 된다. 그런 값은 계약에 없어 끊는다.
  if (fraction.length > SCALE) throw new RangeError(`소수 넷째를 넘는 투찰률이다: ${rate}`);
  return BigInt(`${whole}${fraction.padEnd(SCALE, "0")}`);
}

/** `minuend − subtrahend`를 소수 넷째까지 정확히 뺀다. 부동소수를 거치지 않는다. */
export function rateDifference(minuend: BaseRelativeBidRate, subtrahend: BaseRelativeBidRate): PercentagePointDifference {
  const difference = tenThousandths(minuend) - tenThousandths(subtrahend);
  const magnitude = (difference < 0n ? -difference : difference).toString().padStart(SCALE + 1, "0");
  const text = `${magnitude.slice(0, -SCALE)}.${magnitude.slice(-SCALE)}`;
  return percentagePointDifference(difference < 0n ? `-${text}` : text);
}
