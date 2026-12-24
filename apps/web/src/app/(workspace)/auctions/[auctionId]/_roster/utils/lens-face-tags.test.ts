import { describe, expect, test } from 'bun:test';

import { LOOKS } from '@/app/(workspace)/auctions/[auctionId]/_utils/plot-look';
import { rateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';

import { halfOf } from './lens-face-tags';
import { faceWindow, lensView } from './lens';
import type { Spot, SpotKind } from './spots';

const spot = (kind: SpotKind, rate: string, name: string): Spot => ({
  key: kind,
  kind,
  name,
  rate: rateOf(rate),
  look: LOOKS.crowd
});
const trio = (won: string, mine: string, eatbid: string, name = '가나푸드') => [
  spot('won', won, '다라유통'),
  spot('mine', mine, name),
  spot('eatbid', eatbid, 'eatbid 추천')
];
const tagsOf = (radius: number, spots: readonly Spot[]) =>
  lensView({
    place: { cx: radius, cy: radius, radius },
    window: faceWindow(spots),
    spots,
    floor: null,
    roomy: false
  }).tags;

/** 셋의 이름이 모두 서고, 서로 겹치지 않고, 유리 안에 있는지 본다. */
function expectThreeNames(spots: readonly Spot[]) {
  const radius = 103;
  const tags = tagsOf(radius, spots);
  expect(tags.map((tag) => tag.spot.kind).toSorted()).toEqual(['eatbid', 'mine', 'won']);
  for (const tag of tags) {
    const half = halfOf(tag.spot.name);
    expect(Math.abs(tag.x - radius) + half).toBeLessThanOrEqual(radius);
    for (const other of tags)
      if (other !== tag && other.y === tag.y)
        expect(Math.abs(other.x - tag.x)).toBeGreaterThanOrEqual(
          half + halfOf(other.spot.name) - 0.01
        );
  }
}

describe('접힌 돋보기의 이름표는 겹치지 않고 유리 안에 선다', () => {
  test('eatbid 값이 가장 낮다', () => expectThreeNames(trio('90.020', '90.040', '90.006')));

  test('eatbid 값이 내 값과 붙어 있다', () => expectThreeNames(trio('90.020', '90.040', '90.042')));

  test('셋이 거의 같다', () => expectThreeNames(trio('90.020', '90.021', '90.022')));

  test('업체 이름이 길다', () =>
    expectThreeNames(trio('90.020', '90.040', '90.006', '가나다라마바사아자식자재유통')));

  test('유리가 작아 eatbid 이름이 못 서면 낙찰과 내 값의 이름만 남긴다', () => {
    const tags = tagsOf(84, trio('90.020', '90.040', '90.006'));
    expect(tags.map((tag) => tag.spot.kind)).toEqual(['won', 'mine']);
  });
});
