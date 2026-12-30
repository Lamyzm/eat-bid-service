/** @module 책임: 내 값이 낙찰과 얼마나 떨어졌는지 하루 그림의 한마디로 말한다: `낙찰보다 0.150%p 위`, `낙찰보다 12원 아래`, `낙찰`, `하한미달`. */
import { compareDecimals, decimalScale, sumAtScale, scaledText } from '@/shared/lib/decimal-sum';
import { formatWonAmount } from '@/shared/lib/number-format';

import { MILLI_PER_POINT, type BasePercent } from './base-percent';
import type { MyEntry } from './my-notices';

/** 적은 글끼리 뺀 차이를 쓴다. 셋째 자리까지 같으면 원 차이를 쓰고, 금액을 모르면 말하지 않는다. */
export function gapText(entry: MyEntry, award: BasePercent): string | null {
  if (entry.won) return '낙찰';
  if (entry.belowFloor) return '하한미달';
  const milli = entry.rate.shownMilli - award.shownMilli;
  if (milli !== 0)
    return `낙찰보다 ${(Math.abs(milli) / MILLI_PER_POINT).toFixed(3)}%p ${milli > 0 ? '위' : '아래'}`;
  const { submittedWon, awardedWon } = entry;
  if (submittedWon === null || awardedWon === null) return null;
  const order = compareDecimals(submittedWon, awardedWon);
  if (order === 0) return '낙찰과 같은 금액';
  const [high, low] = order > 0 ? [submittedWon, awardedWon] : [awardedWon, submittedWon];
  const scale = decimalScale([high, low]);
  const difference = sumAtScale([high], scale) - sumAtScale([low], scale);
  return `낙찰보다 ${formatWonAmount(scaledText(difference, scale))} ${order > 0 ? '위' : '아래'}`;
}
