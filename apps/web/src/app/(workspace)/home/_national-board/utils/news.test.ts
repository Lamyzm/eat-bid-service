import { describe, expect, test } from 'bun:test';

import { emptyNewsText, isUnread, newsCount } from './news';

describe('볼 소식', () => {
  test('모두는 새 공고와 결과를 더한 수다', () => {
    expect(newsCount({ notices: 12, results: 5 }, 'all')).toBe(17);
    expect(newsCount({ notices: 12, results: 5 }, 'notices')).toBe(12);
    expect(newsCount({ notices: 12, results: 5 }, 'results')).toBe(5);
  });

  test('수집이 늦은 갈래의 0건만 아직 읽지 못한 수로 친다', () => {
    expect(isUnread(0, 'notices', ['notices'])).toBe(true);
    expect(isUnread(0, 'results', ['notices'])).toBe(false);
    expect(isUnread(0, 'all', ['notices'])).toBe(true);
    expect(isUnread(0, 'all', [])).toBe(false);
    expect(isUnread(3, 'notices', ['notices'])).toBe(false);
  });

  test('빈 목록은 무엇이 없는지 말하고, 수집이 늦은 갈래는 없다고 하지 않는다', () => {
    expect(emptyNewsText('all', [])).toBe('새 공고와 결과가 아직 없어요');
    expect(emptyNewsText('notices', [])).toBe('새 공고가 아직 없어요');
    expect(emptyNewsText('notices', ['results'])).toBe('새 공고가 아직 없어요');
    expect(emptyNewsText('results', ['results'])).toBe('결과가 아직 반영되지 않았어요');
    expect(emptyNewsText('all', ['results'])).toBe('결과가 아직 반영되지 않았어요');
    expect(emptyNewsText('all', ['notices', 'results'])).toBe(
      '새 공고와 결과가 아직 반영되지 않았어요'
    );
  });
});
