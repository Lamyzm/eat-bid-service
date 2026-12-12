import { describe, expect, test } from 'bun:test';

import { fieldMessages, joinIds } from './form-wiring';

describe('폼 칸 잇기 판정', () => {
  test('검증기가 돌려준 글과 Zod issue를 같은 오류 꼴로 맞추고 빈 글과 모르는 값은 버린다', () => {
    expect(
      fieldMessages(['칸을 채워 주세요', '', { message: '숫자만 적어 주세요' }, 3, null])
    ).toEqual([{ message: '칸을 채워 주세요' }, { message: '숫자만 적어 주세요' }]);
  });

  test('describedby는 비지 않은 id만 띄어 잇고 하나도 없으면 속성을 두지 않는다', () => {
    expect(joinIds('a-error', undefined, '', 'a-desc')).toBe('a-error a-desc');
    expect(joinIds(undefined, '')).toBeUndefined();
  });
});
