import { describe, expect, test } from 'bun:test';

import { emptyNewsText, isUnread, newsCount, newsDigits } from './news';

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

  test('아직 읽지 못한 갈래의 숫자는 0 대신 줄표로 쓴다', () => {
    expect(newsDigits(1_204, 'results', [])).toBe('1,204');
    expect(newsDigits(0, 'results', [])).toBe('0');
    expect(newsDigits(0, 'results', ['results'])).toBe('–');
  });

  test('오늘의 빈 목록은 아직 없다고 하고, 지난 날의 빈 목록은 그날 없었다고 한다', () => {
    expect(emptyNewsText('all', false)).toBe('들어온 새 공고와 결과가 아직 없어요');
    expect(emptyNewsText('results', true)).toBe('이날 들어온 결과가 없어요');
  });
});
