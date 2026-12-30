import { describe, expect, test } from 'bun:test';

import { wonDigits, wonText } from './won';

describe('금액 글자', () => {
  test('복사할 금액은 eaT 입력 칸에 그대로 붙는 숫자뿐이고, 보이는 금액은 쉼표와 원을 붙인다', () => {
    expect(wonDigits('7561233.00')).toBe('7561233');
    expect(wonText('7561233.00')).toBe('7,561,233원');
  });
});
