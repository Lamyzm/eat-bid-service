/**
 * @module 책임: 공고 줄을 달 칸으로 나누고 그래프 아래 달별 칸(하한미달·넣은 공고·공고)과 머리 숫자를 같은 셈 하나에서 낸다.
 *
 * 머리 숫자와 달 칸이 따로 세면 화면 사이 숫자가 어긋난다(#281 숫자 대조). 그래서 합계는 달 칸을 더해서만 만든다.
 */
import type { Temporal } from '@eatbid/domain';

import {
  averageMilli,
  isBelowFloor,
  isFarFromFloor,
  milliOf,
  type Milli,
  type RateNotice
} from './rate-values';

/** 한 달 칸이다. 내 기록이 시작되기 전 달은 내 숫자를 셀 수 없어 `mine`이 null이다. */
export type RateMonth = {
  readonly month: Temporal.PlainYearMonth;
  readonly notices: readonly RateNotice[];
  readonly noticeCount: number;
  readonly mine: { readonly submitted: number; readonly belowFloor: number } | null;
  /** 낙찰 값 평균(유찰 뺀 공고)이다. 공고가 없거나 모두 유찰이면 null이다. */
  readonly winningAverage: Milli | null;
  readonly winningCount: number;
  /** 내 값 평균이다. 하한에서 동떨어진 값(`isFarFromFloor`)은 빼고 낸다 — 금액 자리 실수 하나가 평균을 수 %p 끈다(#788). */
  readonly mineAverage: Milli | null;
  /** 평균에서 뺀 동떨어진 내 값 수다. 뺐다는 사실을 화면이 함께 말한다. */
  readonly mineFar: number;
  /** 이 달 공고 하한의 가장 낮은 값·가장 높은 값·평균이다. 공고가 없으면 null이다. */
  readonly floor: { readonly low: Milli; readonly high: Milli; readonly average: Milli } | null;
};

export type RateTotals = {
  readonly noticeCount: number;
  /** 내 기록이 있는 달만 더한 값이다. 창 전체가 기록 전이면 null이다. */
  readonly submitted: number | null;
  readonly belowFloor: number | null;
};

const monthKey = (month: Temporal.PlainYearMonth) => month.toString();

function isBeforeRecord(
  month: Temporal.PlainYearMonth,
  recordStart: Temporal.PlainYearMonth | null
): boolean {
  if (recordStart === null) return false;
  return (
    month.year < recordStart.year ||
    (month.year === recordStart.year && month.month < recordStart.month)
  );
}

function presentMonth(
  month: Temporal.PlainYearMonth,
  notices: readonly RateNotice[],
  recordStart: Temporal.PlainYearMonth | null
): RateMonth {
  const withWinner = notices.flatMap((notice) =>
    notice.winning === null ? [] : [milliOf(notice.winning)]
  );
  const mineValues = notices.flatMap((notice) =>
    notice.mine === null ? [] : [milliOf(notice.mine)]
  );
  const mineNear = notices.flatMap((notice) =>
    notice.mine === null || isFarFromFloor(notice) ? [] : [milliOf(notice.mine)]
  );
  const floors = notices.map((notice) => milliOf(notice.floor));
  return {
    month,
    notices,
    noticeCount: notices.length,
    mine: isBeforeRecord(month, recordStart)
      ? null
      : { submitted: mineValues.length, belowFloor: notices.filter(isBelowFloor).length },
    winningAverage: averageMilli(withWinner),
    winningCount: withWinner.length,
    mineAverage: averageMilli(mineNear),
    mineFar: mineValues.length - mineNear.length,
    floor:
      floors.length === 0
        ? null
        : {
            low: Math.min(...floors),
            high: Math.max(...floors),
            average: averageMilli(floors) ?? 0
          }
  };
}

/**
 * 창의 달마다 칸 하나를 낸다. 창 밖 공고는 버리지 않고 오류로 본다 — 머리 숫자는 화면이 따로 받으므로, 조용히 버리면 칸 합이
 * 머리보다 작아진다.
 */
export function rateMonths(
  months: readonly Temporal.PlainYearMonth[],
  notices: readonly RateNotice[],
  recordStart: Temporal.PlainYearMonth | null
): readonly RateMonth[] {
  const byMonth = new Map<string, RateNotice[]>(months.map((month) => [monthKey(month), []]));
  for (const notice of notices) {
    const bucket = byMonth.get(monthKey(notice.closedOn.toPlainYearMonth()));
    if (bucket === undefined)
      throw new Error(`창 밖 공고다: ${notice.id} ${notice.closedOn.toString()}`);
    bucket.push(notice);
  }
  return months.map((month) =>
    presentMonth(month, byMonth.get(monthKey(month)) ?? [], recordStart)
  );
}

/** 머리 숫자다. 달 칸을 더해서만 만든다. */
export function rateTotals(months: readonly RateMonth[]): RateTotals {
  const recorded = months.flatMap((month) => (month.mine === null ? [] : [month.mine]));
  return {
    noticeCount: months.reduce((total, month) => total + month.noticeCount, 0),
    submitted:
      recorded.length === 0 ? null : recorded.reduce((total, mine) => total + mine.submitted, 0),
    belowFloor:
      recorded.length === 0 ? null : recorded.reduce((total, mine) => total + mine.belowFloor, 0)
  };
}

/** 보이는 창 안에 내 값이 하나라도 있나. 없으면 내 줄·내 범례를 통째로 뺀다(넣은 공고 없는 학교). */
export function hasMine(months: readonly RateMonth[]): boolean {
  return months.some((month) => (month.mine?.submitted ?? 0) > 0);
}
