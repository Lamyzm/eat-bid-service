import { describe, expect, test } from 'bun:test';

import { fillScript, scriptBlanks, SCRIPT_BLANKS, type ScriptValues } from './fill-script';

const values: ScriptValues = {
  '담당자 이름': '담당자 1',
  '번호 출처': '인터넷',
  '업체 이름': '예시푸드',
  '바로 다음 순위 건수': '4건',
  '가장 가까웠던 공고': null,
  '그 공고의 금액 차이': null
};
const textOf = (text: string) =>
  fillScript(text, values)
    .map((part) => part.text)
    .join('');

describe('통화 대본의 빈자리', () => {
  test('아는 값은 채우고 앞뒤 글은 그대로 둔다', () => {
    expect(fillScript('지어낸 글 {업체 이름} 뒤', values)).toEqual([
      { kind: 'text', text: '지어낸 글 ' },
      { kind: 'filled', text: '예시푸드' },
      { kind: 'text', text: ' 뒤' }
    ]);
  });

  test('값을 모르면 이름을 적은 빈자리로 남긴다', () => {
    expect(fillScript('{가장 가까웠던 공고}', values)).toEqual([
      { kind: 'blank', text: '가장 가까웠던 공고' }
    ]);
  });

  test('없는 이름의 빈자리도 지우지 않고 보인다', () => {
    expect(fillScript('앞 {없는 이름}', values).at(-1)).toEqual({
      kind: 'blank',
      text: '없는 이름'
    });
  });

  test('닫지 않은 괄호는 글로 읽는다', () => {
    expect(textOf('앞 {업체 이름')).toBe('앞 {업체 이름');
  });

  test('한 글에 빈자리가 여럿이면 모두 채운다', () => {
    expect(textOf('{업체 이름}, {담당자 이름}, {번호 출처}')).toBe('예시푸드, 담당자 1, 인터넷');
  });

  test('업체를 모른 채 보면 빈자리를 모두 이름으로 남긴다', () => {
    expect(scriptBlanks('{업체 이름} 뒤 {번호 출처}')).toEqual([
      { kind: 'blank', text: '업체 이름' },
      { kind: 'text', text: ' 뒤 ' },
      { kind: 'blank', text: '번호 출처' }
    ]);
  });

  test('빈자리 이름은 겹치지 않는다', () => {
    expect(new Set(SCRIPT_BLANKS).size).toBe(SCRIPT_BLANKS.length);
  });
});
