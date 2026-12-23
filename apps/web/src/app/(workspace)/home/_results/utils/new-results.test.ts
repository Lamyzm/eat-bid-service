import { describe, expect, test } from 'bun:test';

import { openedRow } from '@/app/(workspace)/home/__fixtures__/home';
import { openedNoticesOfHome } from '@/app/(workspace)/home/_utils/notices';
import { isNewNotice, newResultsOf } from './new-results';

const situation = {
  kind: 'new-results' as const,
  total: 9,
  latestPublishedAt: '2026-11-23T01:30:00Z',
  seenThrough: '2026-11-22T09:00:00Z',
  rows: []
};

describe('새 결과', () => {
  test('확인한 시각은 계정에 하나라 사업장을 좁혀 보면 새 결과를 말하지 않는다', () => {
    expect(newResultsOf(situation, [])?.count).toBe(9);
    expect(newResultsOf(situation, ['1'])).toBeNull();
    expect(newResultsOf({ ...situation, total: 0 }, [])).toBeNull();
    expect(newResultsOf({ kind: 'opening-day' }, [])).toBeNull();
  });

  test('마지막 확인 뒤에 나온 결과에만 표지를 붙인다', () => {
    const published = (publishedAt: string | null) => {
      const [notice] = openedNoticesOfHome([openedRow({ state: { publishedAt } })]);
      if (notice === undefined) throw new Error('공고가 없다');
      return isNewNotice(notice, newResultsOf(situation, []));
    };
    expect(published('2026-11-22T09:00:00.000001Z')).toBe(true);
    expect(published('2026-11-22T09:00:00Z')).toBe(false);
    expect(published(null)).toBe(false);
  });
});
