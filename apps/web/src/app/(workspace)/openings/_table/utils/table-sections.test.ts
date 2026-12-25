import { describe, expect, test } from 'bun:test';

import { awarded, notice, openingDay } from '@/app/(workspace)/openings/__fixtures__/opening-day';
import { dayView } from '@/app/(workspace)/openings/_utils/day-view';
import { openingNotices } from '@/app/(workspace)/openings/_utils/opening-notice';

import { firstLines, lineCount, lineOf, tableSections } from './table-sections';

const day = openingNotices(
  openingDay([
    awarded('1'),
    awarded('2', { floorRate: { value: '88.000', unit: 'percentage-points' } }),
    awarded('3'),
    notice('4', 'failed'),
    notice('5', 'scheduled')
  ])
);
const sections = (sort: 'floor' | 'bidders') =>
  tableSections(dayView(day, new Map(), { sido: null, who: 'all', sort }));

describe('전국 개찰 표의 묶음', () => {
  test('하한율 묶음 다음에 그림에 없는 공고를 종류별로 둔다', () => {
    expect(sections('floor').map(({ title }) => title)).toEqual([
      '하한율 90% 공고 2건',
      '하한율 88% 공고 1건',
      '개찰 전 1건',
      '유찰 1건'
    ]);
  });

  test('업체 적은 순은 하한율로 나누지 않는다', () => {
    expect(sections('bidders').map(({ title }) => title)).toEqual([
      null,
      '개찰 전 1건',
      '유찰 1건'
    ]);
  });

  test('공고가 몇째 줄인지 묶음을 이어 센다', () => {
    const ids = sections('floor').flatMap(({ lines }) =>
      lines.map(({ notice }) => notice.auctionId)
    );
    expect(ids.map((id) => lineOf(sections('floor'), id))).toEqual([1, 2, 3, 4, 5]);
    expect([lineOf(sections('floor'), '99'), lineOf(sections('floor'), null)]).toEqual([0, 0]);
  });

  test('나눠 붙이는 동안에도 제목은 묶음 전체의 건수를 말한다', () => {
    const cut = firstLines(sections('floor'), 1);
    expect(cut.map(({ title, lines }) => [title, lines.length])).toEqual([
      ['하한율 90% 공고 2건', 1]
    ]);
    expect(lineCount(firstLines(sections('floor'), 4))).toBe(4);
    expect(lineCount(sections('floor'))).toBe(5);
  });
});
