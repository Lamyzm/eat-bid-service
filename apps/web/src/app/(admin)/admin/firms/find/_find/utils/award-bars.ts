/**
 * @module 책임: 낙찰과 참여 업체 평균을 견주는 막대의 길이와 끝을 정한다. 한 업체가 유난히 커도 나머지 막대가 납작해지지 않게 눈금의 끝을 그 업체에 맞추지 않고,
 * 끝을 넘은 막대는 끊어 그린다(#1676).
 */
import type { OperatorListedFirm } from '@/api/operator';
import { comparesToAverage } from '@/app/(admin)/admin/firms/_listed-firm/utils/listed-firm';
import { groupDigits } from '@/shared/lib/number-format';

import type { FirmRow } from './firm-rows';

export interface AwardBar {
  /** 눈금의 끝을 1로 본 길이다. */
  readonly share: number;
  /** 눈금의 끝을 넘어 끊어 그린다. */
  readonly cut: boolean;
  readonly text: string;
}

export interface AwardBars {
  readonly awarded: AwardBar;
  /** 나란히 그리면 안 되는 업체는 null이고 평균을 글로만 적는다. */
  readonly average: AwardBar | null;
  readonly averageText: string;
}

/**
 * 눈금의 끝은 둘째로 큰 업체의 수다. 가장 큰 업체는 긴 막대가 끊기더라도 짧은 막대가 그 절반을 넘지 않게 끝을 더 늘린다. 늘리지 않으면 두 막대가 모두 끝에 닿아
 * 낙찰이 평균만큼 되는 업체로 보인다. 한 건도 없는 목록도 막대가 설 수 있게 1보다 작아지지 않는다.
 */
export function awardBarEnd(rows: readonly FirmRow[]): number {
  let largest = { longer: 0, shorter: 0 };
  let second = 0;
  for (const { firm } of rows) {
    const average = comparesToAverage(firm) ? Number(firm.averageAwardCount) : 0;
    const longer = Math.max(firm.awardedCount, average);
    if (longer > largest.longer) {
      second = largest.longer;
      largest = { longer, shorter: Math.min(firm.awardedCount, average) };
    } else if (longer > second) second = longer;
  }
  const end = rows.length > 1 ? Math.max(second, largest.shorter * 2) : largest.longer;
  return Math.max(Math.min(end, largest.longer), 1);
}

function barOf(value: number, end: number, text: string): AwardBar {
  return { share: Math.min(value / end, 1), cut: value > end, text };
}

export function awardBars(firm: OperatorListedFirm, end: number): AwardBars {
  const averageText = groupDigits(firm.averageAwardCount);
  return {
    awarded: barOf(firm.awardedCount, end, groupDigits(firm.awardedCount)),
    average: comparesToAverage(firm)
      ? barOf(Number(firm.averageAwardCount), end, averageText)
      : null,
    averageText
  };
}
