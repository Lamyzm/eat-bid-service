import { describe, expect, test } from 'bun:test';

import { isFirstEntry, markEntered, RETURN_MARK_SCRIPT } from './entry-roll';

describe('첫 굴림을 정하는 자리(entry-roll)', () => {
  test('한 번 들어온 화면은 다시 서도 처음이 아니고, 다른 화면은 처음이다', () => {
    expect(isFirstEntry('시험 화면 가')).toBe(true);
    markEntered('시험 화면 가');
    expect(isFirstEntry('시험 화면 가')).toBe(false);
    expect(isFirstEntry('시험 화면 나')).toBe(true);
  });

  test('뒤로 가기로 다시 받은 문서에만 첫 그림 전에 표지를 단다', () => {
    const marked = (type: string) => {
      const names: string[] = [];
      const performance = { getEntriesByType: () => [{ type }] };
      const document = { documentElement: { setAttribute: (name: string) => names.push(name) } };
      new Function('performance', 'document', RETURN_MARK_SCRIPT)(performance, document);
      return names;
    };
    expect(marked('back_forward')).toEqual(['data-returning']);
    expect(marked('navigate')).toEqual([]);
    expect(marked('reload')).toEqual([]);
  });
});
