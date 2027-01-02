import { describe, expect, test } from 'bun:test';

import { firm } from '@/app/(admin)/admin/firms/__fixtures__/firms';

import { recommendablePercent } from './listed-firm';

describe('추천이 나오는 공고의 비율', () => {
  const percent = (bidCount: number, recommendable: number, unknownFloorBidCount = 0) =>
    recommendablePercent(
      firm('1', { bidCount, recommendableBids: { bidCount: recommendable, unknownFloorBidCount } })
    );

  test('소수점 아래는 버려 기준 미만인 업체가 기준과 같은 수로 보이지 않게 한다', () => {
    expect([percent(200, 57), percent(1000, 399), percent(3, 3)]).toEqual([28, 39, 100]);
  });

  test('하한율을 모르는 공고는 분모에서 빼고, 아는 공고가 없거나 세지 않았으면 비율을 내지 않는다', () => {
    expect(percent(10, 4, 2)).toBe(50);
    expect(percent(2, 0, 2)).toBeNull();
    expect(recommendablePercent(firm('1', { recommendableBids: null }))).toBeNull();
    const { recommendableBids: _, ...before } = firm('1');
    expect(recommendablePercent(before)).toBeNull();
  });
});
