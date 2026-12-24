import { describe, expect, test } from 'bun:test';

import { LOOKS } from '@/app/(workspace)/auctions/[auctionId]/_utils/plot-look';
import { rateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';

import { faceWindow, lensView } from './lens';
import type { Spot, SpotKind } from './spots';

const spot = (kind: SpotKind, rate: string, name = '가나푸드'): Spot => ({
  key: `${kind}-${rate}`,
  kind,
  name,
  rate: rateOf(rate),
  look: LOOKS.crowd
});
const place = (radius: number) => ({ cx: radius, cy: radius, radius });
const view = (radius: number, spots: readonly Spot[], span = 0.3) =>
  lensView({
    place: place(radius),
    window: { center: 90, span },
    spots,
    floor: rateOf('89.99'),
    roomy: true
  });

describe('돋보기의 자리', () => {
  test('작은 유리에서는 눈금 글이 서로 닿으므로 눈금만 남긴다', () => {
    expect(view(320, []).ticks.some(({ named }) => named)).toBe(true);
    const small = view(110, []);
    expect(small.ticks.length).toBeGreaterThan(0);
    expect(small.ticks.some(({ named }) => named)).toBe(false);
  });

  test('자리가 모자라면 낙찰과 내 값의 이름이 먼저 서고 점은 모두 남는다', () => {
    const crowd = Array.from({ length: 12 }, (_, index) => spot('other', `90.00${index % 10}`));
    const { tags, dots } = view(140, [...crowd, spot('mine', '90.002'), spot('won', '90.001')]);
    expect(tags.slice(0, 2).map((tag) => tag.spot.kind)).toEqual(['won', 'mine']);
    expect(tags.length).toBeLessThan(14);
    expect(dots).toHaveLength(14);
    expect(dots.at(-1)?.spot.kind).toBe('won');
  });

  test('접힌 칸은 낙찰과 내 값을 함께 담고 멀리 있는 eatbid 값은 따라가지 않는다', () => {
    const window = faceWindow([
      spot('won', '90.010'),
      spot('mine', '90.030'),
      spot('eatbid', '91.500')
    ]);
    expect(window.center).toBeCloseTo(90.02, 6);
    expect(window.span).toBeLessThan(0.1);
  });
});
