import { describe, expect, test } from 'bun:test';

import { LOOKS } from '@/app/(workspace)/auctions/[auctionId]/_utils/plot-look';
import { rateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';

import { faceFigure } from './face-figure';
import type { Spot, SpotKind } from './spots';

const spot = (kind: SpotKind, rate: string, name: string): Spot => ({
  key: `${kind}${rate}`,
  kind,
  name,
  rate: rateOf(rate),
  look: LOOKS.crowd
});
const spots = [
  spot('won', '90.020', '다라유통'),
  spot('mine', '90.040', '가나푸드'),
  spot('eatbid', '90.006', 'eatbid 추천')
];
const figure = (width: number, height: number, more: readonly Spot[] = []) =>
  faceFigure({ width, height, spots: [...spots, ...more], floor: null, floorRate: 90 });

describe('접힌 명단 칸의 그림 자리', () => {
  test('유리가 작으면 eatbid 값의 이름을 유리와 겹치지 않는 왼쪽에 적는다', () => {
    const { aside, lens } = figure(330, 235);
    expect(aside?.spot.name).toBe('eatbid 추천');
    expect(lens!.place.cx - lens!.place.radius).toBeGreaterThan(118 - 10);
  });

  test('유리가 크면 이름이 모두 유리 안에 서고 점과 글자도 커진다', () => {
    const { aside, lens } = figure(560, 700);
    expect(aside).toBeNull();
    expect(lens!.grow).toBeGreaterThan(1.5);
    expect(lens!.view.tags).toHaveLength(3);
  });

  test('축보다 높은 값의 수가 오른쪽 끝에 서면 유리는 왼쪽에, 이름은 오른쪽에 선다', () => {
    const { beam, aside, lens } = figure(330, 235, [spot('other', '99.000', '마바유통')]);
    expect(beam.beyond).toBe(1);
    expect(lens!.place.cx + lens!.place.radius).toBeLessThan(aside!.x);
  });

  test('유리가 설 자리가 없으면 띠만 남긴다', () => {
    expect(figure(300, 180).lens).toBeNull();
  });

  test('점이 높이 쌓이면 하한 글자는 점 아래에, 유리는 점 위에 선다', () => {
    const crowd = Array.from({ length: 24 }, (_, index) =>
      spot('other', `90.${String(100 + index * 12).padStart(3, '0')}`, `업체${index}`)
    );
    const { beam, lens } = figure(350, 300, crowd);
    const lowest = Math.max(...beam.dots.map(({ y, radius }) => y + radius));
    expect(beam.textY - lowest).toBeGreaterThan(10);
    expect(beam.textY).toBeLessThan(300);
    const { cx, cy, radius } = lens!.place;
    expect(beam.dots.every((dot) => Math.hypot(dot.x - cx, dot.y - cy) > radius)).toBe(true);
  });

  test('참여 업체가 백 곳을 넘으면 점을 작게 그려 하한 글자도 유리도 점에 겹치지 않는다', () => {
    // 하한 가까이에 몰리고 위로 갈수록 드문 명단이다.
    const crowd = Array.from({ length: 123 }, (_, index) =>
      spot('other', (89.4 + 2.4 * (index / 123) ** 1.6).toFixed(3), `업체${index}`)
    );
    for (const [width, height] of [
      [330, 235],
      [350, 300],
      [330, 180],
      [700, 200]
    ] as const) {
      const { beam, lens } = figure(width, height, crowd);
      const lowest = Math.max(...beam.dots.map(({ y, radius }) => y + radius));
      expect(beam.textY - lowest).toBeGreaterThan(10);
      expect(beam.textY).toBeLessThan(height);
      const covered = beam.dots.filter(
        (dot) =>
          lens !== null &&
          Math.hypot(dot.x - lens.place.cx, dot.y - lens.place.cy) < lens.place.radius
      );
      expect(covered).toHaveLength(0);
    }
  });
});
