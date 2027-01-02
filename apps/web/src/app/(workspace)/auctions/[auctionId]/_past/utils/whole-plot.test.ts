import { describe, expect, test } from 'bun:test';

import { LOOKS } from '@/app/(workspace)/auctions/[auctionId]/_utils/plot-look';
import { rateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';

import type { WholeRound } from './whole-history';
import type { WholeLine } from './whole-lines';
import { nearestPoint, wholePlot, wholeRange, wholeScale, xOf } from './whole-plot';

const HEIGHT = 300;
const round = (
  auctionId: string,
  spot: number,
  win: string,
  floor: string | null = '88.000'
): WholeRound => ({
  auctionId,
  openedAt: '2024-03-01T02:00:00Z',
  win: rateOf(win),
  floor: floor === null ? null : rateOf(floor),
  spot
});
const line = (key: WholeLine['key'], rest: Partial<WholeLine> = {}): WholeLine => ({
  key,
  kind: 'value',
  name: key,
  look: LOOKS.won,
  on: true,
  cells: [],
  sum: { label: '모두', value: '' },
  bidsIn: null,
  ...rest
});
const mine = (rates: Readonly<Record<string, string>>, on = true) =>
  line('mine', {
    on,
    bidsIn: (id) => (rates[id] === undefined ? [] : [{ name: '사업장', rate: rateOf(rates[id]) }])
  });

describe('전체 기간 그림의 세로축', () => {
  const rounds = [round('1', 0.1, '88.400'), round('2', 1.2, '88.900')];

  test('하한, 낙찰, 내 값을 모두 담고 내 줄을 꺼도 축이 움직이지 않는다', () => {
    const on = wholeRange(rounds, [mine({ 1: '87.500' })], false);
    expect(on.low).toBeCloseTo(87.4);
    expect(on.high).toBeCloseTo(89);
    expect(wholeRange(rounds, [mine({ 1: '87.500' }, false)], false)).toEqual(on);
  });

  test('유난히 낮은 내 값 하나가 축을 늘리지 않고, 축 밖의 값은 있는 쪽을 가리킨다', () => {
    const many = Array.from({ length: 40 }, (_, index) =>
      round(String(index), index / 40, '88.400')
    );
    const rates = Object.fromEntries(many.map(({ auctionId }) => [auctionId, '88.200']));
    const range = wholeRange(many, [mine({ ...rates, 0: '9.000' })], false);
    expect(range.low).toBeGreaterThan(87);
    const [first] = many;
    if (first === undefined) throw new Error('공고가 있어야 한다');
    expect(wholeScale(range, HEIGHT).place(rateOf('9.000'), first)?.beyond).toBe('down');
  });

  test('하한을 아는 공고가 하나도 없으면 하한과의 차이를 볼 때도 축이 선다', () => {
    const unknown = [round('1', 0.1, '88.400', null)];
    const range = wholeRange(unknown, [], true);
    expect(Number.isFinite(range.low) && Number.isFinite(range.high)).toBe(true);
    const [first] = unknown;
    if (first === undefined) throw new Error('공고가 있어야 한다');
    expect(wholeScale(range, HEIGHT).place(first.win, first)).toBeNull();
  });
});

describe('전체 기간 그림의 점과 막대', () => {
  const rounds = [
    round('1', 0, '88.400'),
    round('2', 1.97, '88.900'),
    round('3', 1.5, '89.000', null)
  ];
  const plotOf = (lines: readonly WholeLine[], offset = false) =>
    wholePlot({
      history: { rounds, years: ['2025', '2026'], cut: null },
      lines,
      scale: wholeScale(wholeRange(rounds, lines, offset), HEIGHT),
      width: 800
    });
  const drawnIn = (path: string) => path.match(/M/gu)?.length ?? 0;

  test('해마다 폭이 같고 첫 공고와 마지막 공고가 그림 끝에 닿지 않는다', () => {
    expect(xOf({ spot: 0 }, 800, 2)).toBeGreaterThan(20);
    expect(xOf({ spot: 1.99 }, 800, 2)).toBeLessThan(780);
    expect(xOf({ spot: 0.99 }, 800, 2)).toBeLessThan(400);
    expect(xOf({ spot: 1 }, 800, 2)).toBeGreaterThan(400);
  });

  test('하한을 모르는 공고는 막대 없이 낙찰 점만 선다', () => {
    const plot = plotOf([line('won'), line('gap', { kind: 'region' })]);
    expect(drawnIn(plot.rooms)).toBe(2);
    expect(drawnIn(plot.floors)).toBe(2);
    expect(plot.marks.map(({ dots }) => drawnIn(dots))).toEqual([3]);
  });

  test('끈 줄은 그리지 않고, 낙찰을 맨 위에 그린다', () => {
    const own = mine({ 1: '88.300' });
    expect(plotOf([line('won'), own]).marks.map(({ key }) => key)).toEqual(['mine', 'won']);
    expect(plotOf([line('won', { on: false }), own]).marks.map(({ key }) => key)).toEqual(['mine']);
    expect(plotOf([line('won')]).rooms).toBe('');
  });

  test('해마다의 가운데 값은 하한과의 차이를 볼 때만 긋는다', () => {
    const lines = [line('won'), line('gap', { kind: 'region' })];
    expect(plotOf(lines).middles).toBe('');
    expect(drawnIn(plotOf(lines, true).middles)).toBe(2);
  });

  test('가로로 가까운 공고를 고르고, 가로가 같으면 높이가 가까운 공고를 고른다', () => {
    const at = (id: string, x: number, y: number) => ({
      round: round(id, 0, '88.400'),
      x,
      win: { y, beyond: null }
    });
    const points = [at('1', 100, 40), at('2', 100, 200), at('3', 160, 40)];
    expect(nearestPoint(points, 104, 190)?.round.auctionId).toBe('2');
    expect(nearestPoint(points, 150, 200)?.round.auctionId).toBe('3');
    expect(nearestPoint([], 1, 1)).toBeNull();
  });
});
