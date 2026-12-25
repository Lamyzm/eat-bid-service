import { describe, expect, test } from 'bun:test';

import { openingNotices } from '@/app/(workspace)/openings/_utils/opening-notice';
import { awarded, openingDay } from '@/app/(workspace)/openings/__fixtures__/opening-day';

import { awardCell } from './award-cell';

const awardOf = (auction: Parameters<typeof openingDay>[0][number]) =>
  openingNotices(openingDay([auction]))[0]?.award ?? null;

describe('표의 낙찰 칸', () => {
  test('낙찰은 났는데 기초금액 대비 비율을 모르면 업체 이름만 쓰고 결과 모름이라고 하지 않는다', () => {
    const award = awardOf(awarded('1', { award: { name: '나래식품', baseRate: null } }));
    expect(awardCell(award)).toEqual({ value: null, known: true, firm: '나래식품' });
  });

  test('낙찰을 모르는 공고만 결과 모름이다', () => {
    expect(awardCell(null)).toEqual({
      value: '결과 모름',
      known: false,
      firm: null
    });
  });
});
