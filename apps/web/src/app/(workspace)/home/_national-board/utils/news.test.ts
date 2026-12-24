import { describe, expect, test } from 'bun:test';

import { emptyNewsText, newsCount } from './news';

describe('볼 소식', () => {
  test('모두는 새 공고와 결과를 더한 수다', () => {
    expect(newsCount({ notices: 12, results: 5 }, 'all')).toBe(17);
    expect(newsCount({ notices: 12, results: 5 }, 'notices')).toBe(12);
    expect(newsCount({ notices: 12, results: 5 }, 'results')).toBe(5);
  });

  test('오늘의 빈 목록은 아직 없다고 하고, 지난 날의 빈 목록은 그날 없었다고 한다', () => {
    expect(emptyNewsText('all', false)).toBe('들어온 새 공고와 결과가 아직 없어요');
    expect(emptyNewsText('results', true)).toBe('이날 들어온 결과가 없어요');
  });
});
