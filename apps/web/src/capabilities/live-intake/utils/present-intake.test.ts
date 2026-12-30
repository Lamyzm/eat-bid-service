import { describe, expect, test } from 'bun:test';

import { arrivedMarkText } from './present-intake';

describe('새 줄 표지', () => {
  test('`방금 들어옴`에서 `N분 전 들어옴`으로 늙고 들어온 시각이 없으면 없다', () => {
    expect(arrivedMarkText('2026-12-14T01:40:00Z', '2026-12-14T01:40:20Z')).toBe('방금 들어옴');
    expect(arrivedMarkText('2026-12-14T01:40:00Z', '2026-12-14T01:52:00Z')).toBe('12분 전 들어옴');
    expect(arrivedMarkText(null, '2026-12-14T01:42:30Z')).toBeNull();
  });

  test('수집 뒤 30분이 지나면 줄 표지를 거둔다', () => {
    expect(arrivedMarkText('2026-12-14T01:40:00Z', '2026-12-14T02:10:00Z')).toBeNull();
  });
});
