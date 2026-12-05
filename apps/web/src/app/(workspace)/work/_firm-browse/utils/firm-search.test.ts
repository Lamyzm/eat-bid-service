import { describe, expect, test } from 'bun:test';

import { browseTargetOf } from './firm-search';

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
