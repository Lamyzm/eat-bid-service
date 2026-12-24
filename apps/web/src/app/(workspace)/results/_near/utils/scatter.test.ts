import { describe, expect, test } from 'bun:test';

import type { MyResultPointWire } from '@eatbid/contracts/api/v1/me';

import { FACE_RANGE, axisTicks, bandPath, dotPath, plotFrame, plotRows } from './scatter';

const rate = (value: string) => ({ value, unit: 'percentage-points' as const });

function point(input: Partial<MyResultPointWire> = {}): MyResultPointWire {
  return {
    auctionId: '1',
    openedAt: '2026-11-03T02:00:00Z',
    result: 'above-floor',
    floor: rate('89.9000'),
    winning: rate('90.0000'),
    own: rate('90.0500'),
    near: true,
    mine: [{ businessId: '7', rate: rate('90.0500'), result: 'above-floor' }],
    ...input
  };
}

describe('낙찰값과의 차이 그림', () => {
  test('낙찰값에서 떨어진 만큼을 세고, 대표 값만 가까운 점으로 표시한다', () => {
    const [row] = plotRows({
      rows: [
        point({
          mine: [
            { businessId: '7', rate: rate('90.0500'), result: 'above-floor' },
            { businessId: '8', rate: rate('91.2000'), result: 'above-floor' },
            { businessId: '9', rate: rate('89.5000'), result: 'below-floor' }
          ]
        })
      ]
    });
    expect(row!.floorGap).toBeCloseTo(-0.1);
    expect(row!.marks.map(({ kind }) => kind)).toEqual(['near', 'above-floor', 'below-floor']);
    expect(row!.marks[0]!.gap).toBeCloseTo(0.05);
  });

  test('낙찰값이 없는 공고와 읽지 못한 값은 그리지 않는다', () => {
    expect(plotRows({ rows: [point({ winning: null })] })).toEqual([]);
    const [row] = plotRows({
      rows: [point({ mine: [{ businessId: '7', rate: null, result: 'above-floor' }] })]
    });
    expect(row!.marks).toEqual([]);
  });

  test('범위 밖의 값은 가장자리에 눌러 두지 않고 뺀다', () => {
    const far = plotRows({
      rows: [point({ mine: [{ businessId: '7', rate: rate('95.0000'), result: 'above-floor' }] })]
    });
    expect(dotPath(far, FACE_RANGE, 'above-floor')).toBe('');
  });

  test('공고 하나가 가로 한 칸이라 같은 시각의 공고도 겹치지 않는다', () => {
    const { x } = plotFrame(4, FACE_RANGE);
    expect([0, 1, 2, 3].map(x)).toEqual([12.5, 37.5, 62.5, 87.5]);
  });

  test('막대는 하한에서 낙찰값까지다', () => {
    expect(bandPath(plotRows({ rows: [point()] }), { high: 1, low: -1 })).toBe(
      'M50.000 55.000V50.000'
    );
    expect(bandPath(plotRows({ rows: [point({ floor: null })] }), FACE_RANGE)).toBe('');
  });

  test('이름표가 붙으면 건너뛰고, 해가 바뀐 같은 달은 다른 달로 센다', () => {
    const rows = plotRows({
      rows: ['2025-11-03', '2025-11-04', '2026-11-03', '2026-11-04'].map((day, index) =>
        point({ auctionId: String(index), openedAt: `${day}T02:00:00Z` })
      )
    });
    expect(axisTicks(rows, 'month', 10).map(({ label, x }) => [label, x])).toEqual([
      ['11월', 0],
      ['11월', 50]
    ]);
    expect(axisTicks(rows, 'day', 30).map(({ label }) => label)).toEqual(['3일', '3일']);
  });
});
