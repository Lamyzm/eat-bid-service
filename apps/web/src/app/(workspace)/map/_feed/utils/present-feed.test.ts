import { describe, expect, test } from 'bun:test';

import { areaAwardsResponse } from '@/app/(workspace)/map/__fixtures__/notice-map';
import { feedTotalText, presentFeedRows } from './present-feed';

describe('공고 지도 소식 줄 표시 모델', () => {
  test('오늘 개찰은 시각, 앞날은 `12월 18일` 꼴이고 낙찰 업체를 모르면 null이다', () => {
    const today = { ...areaAwardsResponse.rows[0]!, openedAt: '2026-12-19T01:20:00Z' };
    const before = {
      ...areaAwardsResponse.rows[1]!,
      openedAt: '2026-12-18T01:20:00Z',
      winner: null
    };
    const rows = presentFeedRows({ ...areaAwardsResponse, rows: [today, before] });
    expect(rows.map((row) => row.time)).toEqual(['10:20', '12월 18일']);
    expect(rows[1]?.winner).toBeNull();
    expect(rows[0]?.area).toBe('양산시');
  });

  test('판 머리 건수는 펼친 줄 수가 아니라 목록 총수다', () => {
    expect(feedTotalText(areaAwardsResponse)).toBe('지난 30일 329건');
  });
});
