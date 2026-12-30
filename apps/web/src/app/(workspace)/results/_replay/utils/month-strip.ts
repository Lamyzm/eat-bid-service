/**
 * @module 책임: 펼친 `eatbid 값이었다면 낙찰`의 달마다 막대에 어느 달을 세울지 정한다. 고른 방식의 숫자만 쓰므로 막대를 모두 더하면 왼쪽 표의 두 건수와 같다.
 * 응답이 뒤쪽 달만 실은 긴 기간이면 그렇다고 알린다.
 */
import type { ValueMethodFiguresWire } from '@eatbid/contracts/api/v1/me';

import {
  monthPairs,
  type MonthFigures,
  type MonthPair
} from '@/entities/value-method/utils/month-pairs';

export interface MonthStrip {
  readonly pairs: readonly MonthPair[];
  /** `전체`에서만 선다. 같은 이름의 달이 어느 해의 것인지 위에 적는다. */
  readonly years: readonly { readonly year: string; readonly months: number }[];
  /** 앞쪽 달이 빠져, 막대를 더해도 왼쪽 표와 같지 않다. */
  readonly isCut: boolean;
}

export function monthStrip(
  {
    months,
    figures
  }: { months: readonly MonthFigures[]; figures: Pick<ValueMethodFiguresWire, 'compared'> },
  kind: 'year' | 'all'
): MonthStrip {
  const isCut = months.reduce((sum, entry) => sum + entry.figures.compared, 0) < figures.compared;
  if (kind === 'year') return { pairs: monthPairs(months), years: [], isCut };
  // 기록이 시작된 2017년부터 묻는 기간이라 앞쪽 달은 비어 있다. 처음 비교한 달부터 세운다.
  const first = months.findIndex((entry) => entry.figures.compared > 0);
  const shown = months.slice(Math.max(0, first));
  const perYear = new Map<string, number>();
  for (const { month } of shown) {
    const year = month.slice(0, 4);
    perYear.set(year, (perYear.get(year) ?? 0) + 1);
  }
  return {
    pairs: monthPairs(shown),
    years: [...perYear].map(([year, count]) => ({ year, months: count })),
    isCut
  };
}
