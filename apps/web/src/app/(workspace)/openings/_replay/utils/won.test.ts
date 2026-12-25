import { describe, expect, test } from 'bun:test';

import { baseRelative, wonAtRate } from './base-relative';
import { floorWonOf, toWon, wonGap, wonText } from './won';

describe('원 계산', () => {
  test('계약의 금액 글을 잃지 않고 되돌린다', () => {
    expect(wonText(toWon('10050000.00'))).toBe('10,050,000원');
    expect(wonText(toWon('9007199254740993.50'))).toBe('9,007,199,254,740,993.50원');
    expect(wonText(wonGap(toWon('9045000.00'), toWon('9060000.00')))).toBe('15,000원');
  });

  test('하한 금액은 하한율에 예정가격을 곱해 원 단위로 올린다', () => {
    expect(wonText(floorWonOf('90.000', toWon('10050000.00')))).toBe('9,045,000원');
    // 10,050,001원의 90%는 9,045,000.9원이다. 9,045,000원은 하한에 못 미친다.
    expect(wonText(floorWonOf('90.000', toWon('10050001.00')))).toBe('9,045,001원');
    expect(wonText(floorWonOf('84.245', toWon('1000000.00')))).toBe('842,450원');
    // 10,000,106원의 87.745%는 8,774,593.0097원이다. 서버는 1/100원 아래를 버리므로 8,774,593원은 하한미달이 아니다.
    expect(wonText(floorWonOf('87.745', toWon('10000106.00')))).toBe('8,774,593원');
  });

  test('투찰률은 예정가격을 거쳐 기초금액 대비 %가 된다', () => {
    const [planned, base] = [toWon('10050000.00'), toWon('10000000.00')];
    expect(baseRelative('90.000', planned, base)).toBe('90.4500');
    expect(baseRelative('90.123', planned, base)).toBe('90.5736');
    // 자릿수가 하나 더 들어간 값도 쉼표 없이 온다.
    expect(baseRelative('1000.000', planned, base)).toBe('1005.0000');
    expect(wonText(wonAtRate('90.000', planned))).toBe('9,045,000원');
  });
});
