import { describe, expect, it } from 'bun:test';

import { fullDateText, monthSpan, recordMonths, recordPeriodName } from './period-words';

describe('기록의 기간 글', () => {
  it('한 해를 꽉 채우면 제목에 그 해만 적는다', () => {
    const period = { fromKst: '2026-01-01', throughKst: '2026-12-31' };
    expect(recordPeriodName(period)).toBe('2026년');
    expect(recordMonths(period)).toBe('2026년 1~12월');
  });

  it('해를 넘기는 12달은 첫 달과 끝 달을 해와 함께 적는다', () => {
    const period = { fromKst: '2026-02-01', throughKst: '2027-01-31' };
    expect(recordPeriodName(period)).toBe('2026년 2월부터 2027년 1월까지');
    expect(recordMonths(period)).toBe('2026년 2월부터 2027년 1월까지');
  });

  it('비교한 달이 하나면 그 달만 적는다', () => {
    expect(monthSpan('2026-05', '2026-05')).toBe('2026년 5월');
    expect(monthSpan('2026-05', '2026-11')).toBe('2026년 5~11월');
  });

  it('개찰일은 해까지 적는다', () => {
    expect(fullDateText('2026-01-13')).toBe('2026년 1월 13일');
  });
});
