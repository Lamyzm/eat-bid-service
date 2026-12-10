import { describe, expect, test } from 'bun:test';

import { browseTargetOf, isWholeBusinessNumber } from './firm-search';

describe('주소의 둘러볼 업체', () => {
  test('firm이 없으면 내 업체, 양의 정수 글이면 그 업체 하나를 둘러본다', () => {
    expect(browseTargetOf(null)).toEqual({ kind: 'own' });
    expect(browseTargetOf('7701')).toEqual({ kind: 'firm', firmId: '7701' });
  });

  test('이름·0·앞자리 0·빈 값·사업자번호 꼴은 계약이 받지 않는 업체 번호라 틀린 번호로 가른다', () => {
    for (const value of ['청솔푸드', '0', '07701', '', '123-45-67890']) {
      expect(browseTargetOf(value)).toEqual({ kind: 'invalid' });
    }
  });
});

describe('사업자번호 전부를 적었는지', () => {
  test('하이픈·공백을 걷어 열 자리 숫자면 전부로 본다', () => {
    expect(isWholeBusinessNumber('123-45-67890')).toBe(true);
    expect(isWholeBusinessNumber('123 45 67890')).toBe(true);
    expect(isWholeBusinessNumber('1234567890')).toBe(true);
  });

  test('앞부분이나 이름은 전부가 아니다', () => {
    expect(isWholeBusinessNumber('123-45')).toBe(false);
    expect(isWholeBusinessNumber('청솔푸드')).toBe(false);
  });
});
