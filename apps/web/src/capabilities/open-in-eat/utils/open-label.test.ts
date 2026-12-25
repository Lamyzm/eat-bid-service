import { describe, expect, test } from 'bun:test';

import { openLabelOf } from './open-label';

describe('eaT에서 열기 단추의 읽히는 이름', () => {
  test('보이는 글자로 시작하고 누르면 있을 일과 공고 이름을 덧붙인다', () => {
    expect(openLabelOf('notice', false, '가온중학교')).toBe('eaT에서 열기 (가온중학교)');
    expect(openLabelOf('front', false, '가온중학교')).toBe(
      'eaT에서 열기, 첫 화면이 새 창으로 열림 (가온중학교)'
    );
    expect(openLabelOf('install', false, '가온중학교')).toBe(
      'eaT에서 열기, 확장 필요 (가온중학교)'
    );
    expect(openLabelOf('number', false, '가온중학교')).toBe('공고번호 복사 (가온중학교)');
  });

  test('여는 동안에는 여는 중이라고 읽는다', () => {
    expect(openLabelOf('notice', true, '가온중학교')).toBe('여는 중… (가온중학교)');
  });
});
