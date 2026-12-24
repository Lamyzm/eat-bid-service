/** @module 책임: 달마다 보기의 값 표에 어떤 줄이 서는지와 달마다의 칸 글을 정한다. 줄은 그림에 그린 값과 같다. */
import { formatCount } from '@/shared/lib/number-format';

import { rateDigits, type Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { MarketMonth, MonthSpread } from './months';

export interface MonthRow {
  readonly key: string;
  readonly name: string;
  readonly icon: 'mean' | 'box' | 'school' | null;
  /** 칸의 글이다. 없으면 null이다. */
  readonly textOf: (month: MarketMonth) => string | null;
}

function spreadRow(
  key: string,
  name: string,
  icon: MonthRow['icon'],
  pick: (spread: MonthSpread) => Rate
): MonthRow {
  return {
    key,
    name,
    icon,
    textOf: ({ spread }) => (spread === null ? null : rateDigits(pick(spread)))
  };
}

const SCHOOL: MonthRow = {
  key: 'school',
  name: '이 학교 낙찰',
  icon: 'school',
  textOf: ({ school }) => {
    const [first] = school;
    if (first === undefined) return null;
    return school.length === 1 ? rateDigits(first) : formatCount(school.length);
  }
};
const COUNT: MonthRow = {
  key: 'count',
  name: '낙찰 건수',
  icon: null,
  textOf: ({ count }) => (count === 0 ? null : String(count))
};

export const MONTH_ROWS: Readonly<Record<'mean' | 'box', readonly MonthRow[]>> = {
  mean: [
    spreadRow('mean', '평균', 'mean', ({ mean }) => mean),
    spreadRow('middle', '가운데 값', null, ({ p50 }) => p50),
    SCHOOL,
    COUNT
  ],
  box: [
    spreadRow('upper', '중간 50% 가장 높은 값', null, ({ p75 }) => p75),
    spreadRow('middle', '가운데 값', 'box', ({ p50 }) => p50),
    spreadRow('lower', '중간 50% 가장 낮은 값', null, ({ p25 }) => p25),
    SCHOOL,
    COUNT
  ]
};
