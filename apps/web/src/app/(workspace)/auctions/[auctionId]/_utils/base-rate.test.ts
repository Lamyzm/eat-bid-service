import { describe, expect, test } from 'bun:test';

import { baseRelativeOf, gapText, ledgerWonText, moneyText, scaled } from './base-rate';

describe('명단 투찰률을 기초금액 대비 %로 옮기기', () => {
  test('투찰률 × 예정가격 ÷ 기초금액을 소수 넷째에서 반올림한다(장부와 같은 식)', () => {
    expect(baseRelativeOf('89.500', '1010000.00', '1000000.00')).toBe('90.3950');
    // 89.123 × 2,761,700 ÷ 2,800,000 = 87.903924… → 87.9039
    expect(baseRelativeOf('89.123', '2761700.00', '2800000.00')).toBe('87.9039');
  });

  test('기초금액이 0이면 옮기지 않는다', () => {
    expect(baseRelativeOf('89.500', '1000000.00', '0.00')).toBeNull();
  });

  // 운영 attempt 6952982(2026-12-13 읽기 전용 조회): 기초금액 24,700,830원에 예정가격이 단가 37,593.25원으로 적혔다.
  test('예정가격이 단가로 적힌 단가 계약 공고는 0.0x%로 옮기지 않고 값 없음으로 둔다', () => {
    expect(baseRelativeOf('87.995', '37593.25', '24700830.00')).toBeNull();
  });

  test('예정가격이 기초금액의 0.5~2배 밖이면 옮기지 않고, 경계는 서버·mart와 같이 옮긴다', () => {
    expect(baseRelativeOf('90.000', '2000000.01', '1000000.00')).toBeNull();
    expect(baseRelativeOf('90.000', '499999.99', '1000000.00')).toBeNull();
    expect(baseRelativeOf('90.000', '500000.00', '1000000.00')).toBe('45.0000');
    expect(baseRelativeOf('90.000', '2000000.00', '1000000.00')).toBe('180.0000');
  });
});

describe('원 금액과 차이 글', () => {
  test('원 금액은 기초금액 × % ÷ 100을 원 단위로 올린다', () => {
    expect(ledgerWonText('2761700.00', '89.6045')).toBe('2,474,608원');
    expect(ledgerWonText('1000000.00', '89.3000')).toBe('893,000원');
  });

  test('계약 금액 글은 원 아래 0을 떼고 자릿수를 묶는다', () => {
    expect(moneyText('27124318.00')).toBe('27,124,318원');
    expect(moneyText('1234567890.50')).toBe('1,234,567,890.5원');
  });

  test('차이는 소수 넷째 차를 셋째로 반올림한다', () => {
    expect(gapText('89.6000', '89.4000')).toBe('0.200');
    expect(gapText('89.1000', '89.0495')).toBe('0.051');
  });

  test('자리가 넘치는 십진 글은 조용히 자르지 않고 던진다', () => {
    expect(() => scaled('89.12345', 4)).toThrow();
  });
});
