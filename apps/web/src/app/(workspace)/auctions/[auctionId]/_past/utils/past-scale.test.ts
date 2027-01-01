import { describe, expect, test } from 'bun:test';

import { LOOKS } from '@/app/(workspace)/auctions/[auctionId]/_utils/plot-look';
import { rateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

import { pastPlot } from './past-plot';
import { pastScale, wholeTicks } from './past-scale';
import type { PastSeries } from './past-series';

const round = (id: number, floorRate: string, floor: string, win: string) =>
  ({
    auctionId: String(id),
    floorRate,
    cohort: floorRate,
    floor: rateOf(floor),
    win: { party: null, name: '다라유통', rate: rateOf(win) },
    points: null
  }) as unknown as Round;

const usual = Array.from({ length: 6 }, (_, index) =>
  round(index, '90', `89.${index}00`, `89.${index}90`)
);
const odd = round(8, '88', '86.400', '86.700');
const rounds = [...usual.slice(0, 3), odd, ...usual.slice(3)];
const mine: PastSeries = {
  key: 'mine',
  name: '가나푸드',
  look: LOOKS.mine,
  joined: true,
  rateOf: ({ auctionId }) => rateOf(auctionId === '8' ? '86.765' : '89.600'),
  tagOf: () => '가나푸드'
};
const wonY = (height: number) => {
  const scale = pastScale({ rounds, height });
  return usual.map((one) => scale.place(one.win!.rate, one)!.y);
};

describe('지난 낙찰의 세로축', () => {
  test('낮은 그림에서는 하한율이 다른 공고를 축 밖으로 보내 나머지의 차이를 살린다', () => {
    const scale = pastScale({ rounds, height: 100 });
    expect(scale.place(odd.win!.rate, odd)?.beyond).toBe('down');
    const [first, ...rest] = wonY(100);
    expect(first! - rest.at(-1)!).toBeGreaterThan(15);
  });

  test('좁은 칸은 정수 눈금만 같은 높이에 적는다', () => {
    const { ticks } = pastScale({ rounds, height: 300 });
    const whole = wholeTicks(ticks);
    expect(whole.map(({ text }) => text)).toEqual(['86', '87', '88', '89', '90']);
    expect(whole.map(({ y }) => y)).toEqual(
      ticks.filter(({ value }) => value % 1 === 0).map(({ y }) => y)
    );
  });

  test('그림이 높거나 값표가 그 공고를 말하면 모두 축에 담는다', () => {
    expect(pastScale({ rounds, height: 300 }).place(odd.win!.rate, odd)?.beyond).toBeNull();
    const last = pastScale({ rounds: [...usual, odd], height: 100 });
    expect(last.place(odd.win!.rate, odd)?.beyond).toBeNull();
  });

  test('숫자를 적을 자리가 없을 만큼 낮으면 세모만 남기고 높은 값이 늘 위에 선다', () => {
    const missing = { ...mine, rateOf: () => rateOf('8.800') };
    for (const height of [20, 40, 60]) {
      const scale = pastScale({ rounds, height, told: [missing] });
      const plot = pastPlot({ width: 600, scale, rounds, series: [missing] });
      expect(plot.beyond).toEqual([]);
      expect(plot.marks.every(({ beyond }) => beyond === 'down')).toBe(true);
      const yOf = (rate: string) => scale.place(rateOf(rate), usual[0]!)!.y;
      expect(yOf('89.600')).toBeLessThan(yOf('89.000'));
    }
  });

  test('축 밖으로 나간 값은 그림 안에 숫자로 남는다', () => {
    const scale = pastScale({ rounds, height: 100, told: [mine] });
    const plot = pastPlot({ width: 600, scale, rounds, series: [mine] });
    expect(plot.beyond.map(({ text }) => text)).toEqual(['86.765']);
    expect(plot.beyond[0]?.y).toBeLessThan(100);
    expect(plot.columns[3]?.floorY).toBeNull();
  });

  test('좁은 창에서 공고를 덜 세워도 하한율 표지는 전체에서 흔한 하한율을 기준으로 붙는다', () => {
    const shown = [odd, { ...odd, auctionId: '9' }, usual[4]!, usual[5]!];
    const scale = pastScale({ rounds: shown, height: 300 });
    const plot = pastPlot({
      width: 300,
      scale,
      rounds: shown,
      basis: rounds,
      series: []
    });
    expect(plot.columns.map(({ note }) => note)).toEqual(['88%', '88%', null, null]);
  });
});
