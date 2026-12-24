import { describe, expect, test } from 'bun:test';

import { FACETS, notice, TODAY } from '@/app/(workspace)/work/__fixtures__/notices';
import { itemBars, itemFaceName, unknownBar } from './present-items';
import { soonNotices } from './present-soon';

describe('품목(present-items·present-soon)', () => {
  test('막대는 많은 차례이고 0건도 남는다', () => {
    expect(
      itemBars(FACETS, ['육류']).map(({ item, ratio, picked }) => [item, ratio, picked])
    ).toEqual([
      ['수산물', 1, false],
      ['육류', 0.5, true],
      ['곡류', 0, false]
    ]);
  });

  test('접힌 이름은 고른 첫 품목과 나머지 수다', () => {
    expect([itemFaceName([]), itemFaceName(['육류']), itemFaceName(['육류', '곡류'])]).toEqual([
      '전체',
      '육류',
      '육류 외\u00a01개'
    ]);
  });

  test('품목 미표시는 품목으로 거르는 동안에만 누를 수 있다', () => {
    expect(unknownBar(FACETS, { item: [], itemUnknown: false })).toMatchObject({
      count: 3,
      canPick: false
    });
    expect(unknownBar(FACETS, { item: ['육류'], itemUnknown: true })).toMatchObject({
      canPick: true,
      picked: true
    });
  });

  test('이른 공고는 마흔 줄까지 보이고 모르는 칸은 무엇을 모르는지 적는다', () => {
    const many = Array.from({ length: 50 }, (_, index) => notice(String(index + 1)));
    expect(soonNotices(many, TODAY)).toHaveLength(40);
    const [line] = soonNotices(
      [notice('1', { closesAt: null, baseAmount: null, eligibilityAreas: null } as never)],
      TODAY
    );
    expect(line).toMatchObject({
      areas: '참가제한지역 모름',
      amount: '기초금액 모름',
      closes: '마감 시각 모름'
    });
  });
});
