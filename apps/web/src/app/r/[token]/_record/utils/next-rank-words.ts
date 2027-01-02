/** @module 책임: 바로 다음 순위였던 공고의 값 차이를 글, 자 그림의 길이, 1,000원 안쪽 건수로 바꾼다(ADR 0163). */
import type { FirmRecordNextRank } from '@eatbid/contracts/api/v1/firm-records';

import { formatPercent, formatWonAmount } from '@/shared/lib/number-format';

/** 큰 글자로 적는 차이와 그 아래 글이다. 금액을 모르는 공고는 비율이 큰 글자가 된다. */
export function gapWords(notice: FirmRecordNextRank): {
  readonly main: string;
  readonly rate: string | null;
} {
  const rate = `${formatPercent(notice.gapRate.value)}p`;
  return notice.gapAmount === null
    ? { main: rate, rate: null }
    : { main: formatWonAmount(notice.gapAmount.amount), rate };
}

/**
 * 가장 먼 공고를 1로 둔 차이의 길이다. 모두 금액을 알면 금액으로, 하나라도 모르면 비율로 견준다. 한 자에 두 단위를 섞으면 길이를 서로 견줄 수 없다.
 */
export function gapLengths(notices: readonly FirmRecordNextRank[]): readonly number[] {
  const amounts = notices.map(({ gapAmount }) => gapAmount?.amount ?? null);
  const gaps = (
    amounts.every((amount) => amount !== null)
      ? amounts
      : notices.map(({ gapRate }) => gapRate.value)
  ).map(Number);
  const longest = Math.max(...gaps, 0);
  return gaps.map((gap) => (longest > 0 ? Math.max(0, gap) / longest : 0));
}

const CLOSE_WON = BigInt(1_000);

/** 낙찰 값과 1,000원 안쪽인 공고 수다. 금액을 모르는 공고는 세지 않는다. */
export function closeNoticeCount(notices: readonly FirmRecordNextRank[]): number {
  return notices.filter(({ gapAmount }) => {
    if (gapAmount === null) return false;
    const [won = '0', fraction = ''] = gapAmount.amount.split('.');
    return BigInt(won) < CLOSE_WON || (BigInt(won) === CLOSE_WON && !/[1-9]/u.test(fraction));
  }).length;
}
