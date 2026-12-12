import { afterEach, describe, expect, test } from 'bun:test';

import { describedText, fieldMessages, joinIds } from './form-wiring';

afterEach(() => {
  document.body.innerHTML = '';
});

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

  test('알림으로 읽힐 글은 칸 설명 가운데 오류 글뿐이고 저장 시각 같은 설명은 잇지 않는다', () => {
    document.body.innerHTML = `
      <input id='phone' aria-describedby='phone-error phone-desc' />
      <div id='phone-error' data-slot='field-error'>전화번호를 다시 확인해 주세요</div>
      <p id='phone-desc'>12-12 13:46 저장</p>`;
    expect(describedText(document.getElementById('phone')!)).toBe('전화번호를 다시 확인해 주세요');
  });

  test('오류 글 표지가 없는 설명만 있으면 그 글을 읽힌다', () => {
    document.body.innerHTML = `
      <input id='mail' aria-describedby='mail-failure' />
      <p id='mail-failure'>이메일 또는 비밀번호를 확인해 주세요.</p>`;
    expect(describedText(document.getElementById('mail')!)).toBe(
      '이메일 또는 비밀번호를 확인해 주세요.'
    );
  });
});
