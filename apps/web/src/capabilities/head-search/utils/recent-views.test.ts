import { describe, expect, test } from 'bun:test';

import { parseRecentViews, withRecentView, type RecentView } from './recent-views';

const school: RecentView = { kind: 'organization', id: '41', label: '김해초등학교' };
const area: RecentView = { kind: 'area', id: '15653', label: '경남 김해시' };

describe('최근 본 기록', () => {
  test('깨졌거나 모르는 꼴은 버리고 맞는 줄만 읽는다', () => {
    expect(parseRecentViews(null)).toEqual([]);
    expect(parseRecentViews('{깨짐')).toEqual([]);
    expect(
      parseRecentViews(
        JSON.stringify([school, { kind: 'firm', id: '1', label: 'x' }, { ...area, id: '015' }])
      )
    ).toEqual([school]);
  });

  test('새로 연 것이 맨 앞에 서고 같은 것은 한 번만 남으며 다섯까지만 둔다', () => {
    const many = ['1', '2', '3', '4', '5'].map((id) => ({
      kind: 'auction' as const,
      id,
      label: `공고 ${id}`
    }));
    expect(withRecentView([school, area], area)).toEqual([area, school]);
    const next = withRecentView(many, school);
    expect(next.length).toBe(5);
    expect(next[0]).toEqual(school);
    expect(next.at(-1)?.id).toBe('4');
  });
});
