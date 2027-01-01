import { describe, expect, test } from 'bun:test';

import { LOOKS } from '@/app/(workspace)/auctions/[auctionId]/_utils/plot-look';
import { rateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';

import type { Spot, SpotKind } from './spots';
import { stripBeam } from './strip-beam';

const spot = (kind: SpotKind, rate: string, name: string = kind): Spot => ({
  key: `${kind}${rate}`,
  kind,
  name,
  rate: rateOf(rate),
  look: LOOKS.crowd
});
const LIST = [
  spot('other', '89.100'),
  spot('won', '89.670', '참빛축산'),
  spot('mine', '89.804', '가나푸드'),
  spot('other', '91.200')
];
const beam = (
  spots: readonly Spot[],
  floor: string | null = '89.612',
  offer: string | null = null
) =>
  stripBeam({
    width: 320,
    height: 146,
    spots,
    floor: floor === null ? null : rateOf(floor),
    floorRate: 90,
    offer: offer === null ? null : rateOf(offer)
  });

describe('접힌 명단 그림의 자리', () => {
  test('아래 띠는 하한과 낙찰값과 내 값이 모두 드는 구간만 늘린다', () => {
    const { lens, dots } = beam(LIST);
    expect(dots).toHaveLength(4);
    expect(lens?.dots.map(({ kind }) => kind)).toEqual(['won', 'mine']);
    const [won, mine] = lens!.dots;
    expect(lens!.floorX!).toBeLessThan(won!.x);
    expect(won!.x).toBeLessThan(mine!.x);
    expect(lens!.winning!.x + lens!.winning!.width).toBeCloseTo(won!.x, 6);
  });

  test('겹치는 이름표는 한 단 내려가고 칸 밖으로 나가지 않는다', () => {
    const { lens } = beam([spot('won', '89.640', '참빛축산'), spot('mine', '89.650', '가나푸드')]);
    const tags = new Map(lens!.tags.map((tag) => [tag.key, tag]));
    expect(tags.get('floor')?.text).toBe('하한 89.612');
    expect(tags.get('won')?.text).toBe('참빛축산 89.640');
    expect(tags.get('won')!.y).toBeLessThan(lens!.y);
    const near = beam([spot('mine', '89.618', '가나푸드')]).lens!.tags;
    expect(near[1]!.y).toBeGreaterThan(near[0]!.y);
    for (const { x } of lens!.tags) {
      expect(x).toBeGreaterThan(20);
      expect(x).toBeLessThan(300);
    }
  });

  test('자릿수를 빠뜨린 값은 끝에 서고 나머지 자리를 좁히지 않는다', () => {
    const wide = beam([...LIST, spot('own', '8.804')]);
    const plain = beam(LIST);
    expect(wide.dots.find(({ kind }) => kind === 'own')!.x).toBe(6);
    expect(wide.dots.find(({ kind }) => kind === 'won')!.x).toBe(
      plain.dots.find(({ kind }) => kind === 'won')!.x
    );
    const mine = beam([spot('won', '89.670'), spot('mine', '8.804')]);
    expect(mine.lens?.tags.map(({ key }) => key)).toEqual(['floor', 'won']);
  });

  test('받은 추천은 늘린 띠에만 서고, 하한의 이름표와 겹치면 낙찰과 나란히 띠 위에 선다', () => {
    const won = spot('won', '89.870', '참빛축산');
    const { lens, dots } = beam([won], '89.612', '89.630');
    const tags = new Map(lens!.tags.map((tag) => [tag.key, tag]));
    expect(dots).toHaveLength(1);
    expect(lens!.offer!.low).toBe(false);
    expect(lens!.offer!.x).toBeGreaterThan(lens!.winning!.x);
    expect(lens!.offer!.x).toBeLessThan(lens!.winning!.x + lens!.winning!.width);
    expect(tags.get('offer')?.text).toBe('추천 89.630');
    expect(tags.get('offer')!.y).toBe(tags.get('won')!.y);

    const apart = beam([won], '89.612', '89.860').lens!.tags;
    const [floorTag, , offerTag] = apart;
    expect(offerTag!.y).toBe(floorTag!.y);
    const crowded = beam([spot('won', '89.640', '참빛축산')], '89.612', '89.626').lens!.tags;
    expect(new Set(crowded.map(({ y }) => y)).size).toBe(3);
  });

  test('하한보다 낮은 추천도 늘린 띠 안에 빈 마름모로 선다', () => {
    const { lens } = beam([spot('won', '89.670', '참빛축산')], '89.612', '89.400');
    expect(lens!.offer!.low).toBe(true);
    expect(lens!.offer!.x).toBeGreaterThan(0);
    expect(lens!.offer!.x).toBeLessThan(lens!.floorX!);
  });

  test('늘려 볼 값을 하나도 모르면 위 띠만 선다', () => {
    expect(beam([spot('other', '89.1')], null).lens).toBeNull();
  });
});
