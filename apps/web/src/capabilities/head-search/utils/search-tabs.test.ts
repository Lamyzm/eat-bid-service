import { describe, expect, test } from 'bun:test';

import type { SearchGroup, SearchOptionKind } from './search-options';
import { groupsInTab, searchTabs, shownTab } from './search-tabs';

const group = (value: string, kind: SearchOptionKind): SearchGroup => ({
  value,
  items: [{ id: value, kind, label: value, sub: null, href: '/work' }]
});
const groups = [group('지역', 'area'), group('학교', 'school')];

describe('결과 종류 탭(#1326)', () => {
  test('결과가 없는 종류는 자리를 지키되 누를 수 없고 전체는 늘 누를 수 있다', () => {
    expect(searchTabs(groups, true).map((tab) => [tab.label, tab.empty])).toEqual([
      ['전체', false],
      ['학교', false],
      ['업체', true],
      ['지역', false],
      ['화면', true]
    ]);
    expect(searchTabs([], true)[0]).toMatchObject({ key: 'all', empty: false });
  });

  test('업체 화면이 닫힌 배포에는 업체 탭이 없다', () => {
    expect(searchTabs(groups, false).map((tab) => tab.key)).not.toContain('firm');
  });

  test('고른 탭의 결과가 없어지면 전체로 돌아간다', () => {
    expect(shownTab(searchTabs(groups, true), 'school')).toBe('school');
    expect(shownTab(searchTabs([], true), 'school')).toBe('all');
    expect(shownTab([], 'school')).toBe('all');
  });

  test('고른 종류의 묶음만 남긴다', () => {
    expect(groupsInTab(groups, 'school').map((entry) => entry.value)).toEqual(['학교']);
    expect(groupsInTab(groups, 'all')).toHaveLength(2);
  });
});
