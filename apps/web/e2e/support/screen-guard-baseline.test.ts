import { describe, expect, test } from 'bun:test';

import {
  compareWithBaseline,
  describeComparison,
  guardKeyText,
  readScreenGuardBaseline
} from './screen-guard-baseline';

describe('화면 결함 막기 옛 위반 목록', () => {
  test('열쇠는 숫자를 접고 공백을 모아 표본이 바뀌어도 같다', () => {
    expect(guardKeyText('button "전체 12곳"')).toBe(guardKeyText('button  "전체 3곳"'));
    expect(guardKeyText('a "1,234건 · 88.5%"')).toBe('a "#건 · #%"');
  });

  test('목록에 없는 위반은 새 위반, 이번 범위에서 안 보인 열쇠는 사라진 열쇠로 가른다', () => {
    const comparison = compareWithBaseline(
      ['/work|a "새"', '/work|button "옛"'],
      ['/work|button "옛"', '/work|span "고침"', '/results|a "다른 화면"'],
      '/work|'
    );
    expect(comparison.fresh).toEqual(['/work|a "새"']);
    expect(comparison.stale).toEqual(['/work|span "고침"']);
    expect(comparison.kept).toEqual(['/work|button "옛"']);
    expect(describeComparison('pointer-cursor', comparison)).toContain(
      '새 위반 [pointer-cursor] /work|a "새"'
    );
  });

  test('저장소의 목록 파일을 갈래별로 읽는다', () => {
    const baseline = readScreenGuardBaseline();
    expect(Object.keys(baseline).toSorted()).toEqual([
      'interaction-long-task',
      'pointer-cursor',
      'pointer-focus-visible',
      'pointer-hover',
      'shift-navigation',
      'shift-selection'
    ]);
  });
});
