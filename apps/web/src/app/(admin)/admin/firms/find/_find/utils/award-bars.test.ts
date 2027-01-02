import { describe, expect, test } from 'bun:test';

import { firm, firmListResponse } from '@/app/(admin)/admin/firms/__fixtures__/firms';
import { awardBarEnd, awardBars } from './award-bars';
import { firmRows } from './firm-rows';

const rowsOf = (...firms: ReturnType<typeof firm>[]) =>
  firmRows(firmListResponse({ firms }), null, null);

describe('낙찰과 평균 막대', () => {
  test('유난히 큰 업체 하나가 있어도 눈금의 끝은 둘째 업체에 맞고 넘은 막대는 끊는다', () => {
    const big = firm('1', { awardedCount: 100, averageAwardCount: '4.0' });
    const end = awardBarEnd(rowsOf(big, firm('2', { averageAwardCount: '10.0' }), firm('3')));
    expect(end).toBe(10);
    expect(awardBars(big, end).awarded).toEqual({ share: 1, cut: true, text: '100' });
    expect(awardBars(firm('3'), end)).toEqual({
      awarded: { share: 0.4, cut: false, text: '4' },
      average: { share: 0.8, cut: false, text: '8.0' },
      averageText: '8.0'
    });
  });

  test('낙찰이 평균에 못 미치는 업체의 두 막대가 함께 끊기지 않는다', () => {
    const big = firm('1', { awardedCount: 12, averageAwardCount: '40.0' });
    const end = awardBarEnd(rowsOf(big, firm('2', { awardedCount: 1, averageAwardCount: '2.0' })));
    const bars = awardBars(big, end);
    expect(bars.awarded).toMatchObject({ share: 0.5, cut: false });
    expect(bars.average).toMatchObject({ share: 1, cut: true });
  });

  test('높은 투찰 때문에 적어 보이는 업체는 평균을 막대로 견주지 않는다', () => {
    const skewed = firm('1', {
      averageAwardCount: '1234.5',
      standing: { bidsMany: true, awardedFew: false, awardedPercentOfAverage: null }
    });
    expect(awardBarEnd(rowsOf(skewed))).toBe(4);
    expect(awardBars(skewed, 4)).toMatchObject({ average: null, averageText: '1,234.5' });
  });

  test('기준을 정하지 않았으면 가른 적이 없으므로 평균 막대를 그린다', () => {
    expect(awardBars(firm('1', { standing: null }), 8).average?.share).toBe(1);
  });

  test('낙찰과 평균이 모두 0이어도 막대의 길이를 셀 수 있다', () => {
    const none = firm('1', { awardedCount: 0, averageAwardCount: '0.0', standing: null });
    expect(awardBars(none, awardBarEnd(rowsOf(none))).awarded.share).toBe(0);
  });
});
