import { describe, expect, test } from 'bun:test';

import type { PastRow } from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';
import { diffSentence, ownMinusAward, pastPlotModel } from './past-plot';

const DAY = 86_400_000;
const MONTH = 30 * DAY;

function row(id: string, at: number, gapPp: string, dateText = `d${at}`): PastRow {
  return {
    auctionId: id,
    href: `/auctions/${id}` as PastRow['href'],
    at,
    dateText,
    title: '공고',
    bidNo: null,
    base: 10_000_000,
    baseText: '10,000,000원',
    bidders: 10,
    biddersText: '10곳',
    floorRate: '87.745',
    outcome: 'awarded',
    winningText: '88.000%',
    floorText: '87.745%',
    gapPp,
    shownGapPp: gapPp,
    gapText: `+${gapPp}%p`,
    winnerName: null,
    winnerMine: false,
    winnerKey: null,
    recent: true,
    own: {},
    results: {}
  };
}

const ticks = [0, 1, 2, 3].map((index) => ({ at: index * MONTH, label: `${index + 1}월` }));

function model(rows: readonly PastRow[]) {
  return pastPlotModel({
    width: 600,
    from: 0,
    to: 4 * MONTH,
    monthTicks: ticks,
    rows,
    businessId: null,
    showAwards: true,
    medianPp: null,
    top: 0.3
  });
}

describe('학교 지난 공고 점 그림 모델(pastPlotModel)', () => {
  test('세로 눈금 글에 %p 단위를 붙인다', () => {
    expect(model([row('1', DAY, '0.1')]).levels.map((level) => level.label)).toEqual([
      '+0.1%p',
      '+0.2%p',
      '+0.3%p'
    ]);
  });

  test('같은 날 공고의 벌림 몫은 공고마다 같아 내 점이 제 공고 낙찰 점과 같은 가로에 선다', () => {
    const own = {
      valueText: '89.900%',
      gapPp: '0.05',
      shownGapPp: '0.05',
      mark: null,
      below: false
    };
    const rows = [
      row('a', DAY, '0.1', '01-02'),
      row('b', DAY, '0.2', '01-02'),
      { ...row('c', DAY, '0.15', '01-02'), own: { biz: own } }
    ];
    const dots = pastPlotModel({
      width: 600,
      from: 0,
      to: 4 * MONTH,
      monthTicks: ticks,
      rows,
      businessId: 'biz',
      showAwards: true,
      medianPp: null,
      top: 0.3
    }).dots;
    const award = dots.find((dot) => dot.id === 'c');
    const mine = dots.find((dot) => dot.id === 'own-c');
    expect(mine?.x).toBe(award?.x);
    expect(new Set(dots.filter((dot) => dot.kind === 'award').map((dot) => dot.x)).size).toBe(3);
  });

  test('같은 날 개찰한 점은 옆으로 벌려 겹치지 않게 한다', () => {
    const rows = [row('a', DAY, '0.1', '01-02'), row('b', DAY, '0.1', '01-02')];
    const [left, right] = model(rows).dots;
    expect(left?.y).toBe(right?.y);
    expect(Math.abs((right?.x ?? 0) - (left?.x ?? 0))).toBe(5);
  });

  test('하한에 몇 원 모자라 차이가 0인 내 점도 서버 판정대로 하한미달 띠에 둔다', () => {
    const placed = (below: boolean) => {
      const own = {
        valueText: '87.745%',
        gapPp: '0.0000',
        shownGapPp: '0.000',
        mark: null,
        below
      };
      const plot = pastPlotModel({
        width: 600,
        from: 0,
        to: 4 * MONTH,
        monthTicks: ticks,
        rows: [{ ...row('a', DAY, '0.1'), own: { biz: own } }],
        businessId: 'biz',
        showAwards: true,
        medianPp: null,
        top: 0.3
      });
      const dot = plot.dots.find(({ id }) => id === 'own-a');
      return { below: dot?.below, underLine: (dot?.y ?? 0) - plot.floorY };
    };
    expect(placed(true).below).toBe(true);
    expect(placed(true).underLine).toBeGreaterThan(0);
    expect(placed(false)).toEqual({ below: false, underLine: 0 });
  });

  test('차이 보기는 내가 넣은 공고만 두고 내 점과 낙찰 점을 이어 차이를 %p로 적는다', () => {
    const own = {
      valueText: '89.900%',
      gapPp: '0.05',
      shownGapPp: '0.05',
      mark: null,
      below: false
    };
    const rows = [row('a', DAY, '0.1'), { ...row('b', MONTH + DAY, '0.2'), own: { biz: own } }];
    const model = pastPlotModel({
      width: 600,
      from: 0,
      to: 4 * MONTH,
      monthTicks: ticks,
      rows,
      businessId: 'biz',
      showAwards: false,
      medianPp: null,
      top: 0.3,
      view: 'gap'
    });
    expect(model.dots.map((dot) => dot.id).toSorted()).toEqual(['b', 'own-b']);
    expect(model.pairs).toHaveLength(1);
    expect(model.pairs[0]?.diffText).toBe('−0.150%p');
  });
});

describe('차이 문장(diffSentence)', () => {
  /** 낙찰 88.1006, 하한 87.9002다. 적힌 차이는 88.100 − 87.900이다. */
  const award = { ...row('1', DAY, '0.2004'), shownGapPp: '0.200' };
  function sentence(gapPp: string, shownGapPp: string): string | null {
    const own = { valueText: null, gapPp, shownGapPp, mark: null, below: false };
    const diff = ownMinusAward(award, own);
    return diff === null ? null : diffSentence(diff);
  }

  test('부호 대신 높아요·낮아요로 말하고, 차이는 화면에 적힌 두 값을 뺀다', () => {
    // 내 값 88.1410이다. 끝자리까지 빼면 0.0404라 0.040으로 보이지만, 적힌 두 값의 차이는 0.041이다.
    expect(sentence('0.2408', '0.241')).toBe('낙찰 값보다 0.041%p 높아요');
    expect(sentence('0.1887', '0.188')).toBe('낙찰 값보다 0.012%p 낮아요');
  });

  test('끝자리까지 같을 때만 같다고 말하고, 적힌 글만 같으면 어느 쪽인지 말한다', () => {
    expect(sentence('0.2004', '0.200')).toBe('낙찰 값과 같아요');
    expect(sentence('0.2001', '0.200')).toBe('낙찰 값보다 낮아요. 차이는 0.001%p 미만이에요');
    expect(sentence('0.2006', '0.200')).toBe('낙찰 값보다 높아요. 차이는 0.001%p 미만이에요');
  });
});
