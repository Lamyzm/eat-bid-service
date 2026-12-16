import { describe, expect, test } from 'bun:test';

import { instantMilliseconds, kstMonthMiddleMilliseconds } from '@/shared/lib/instant-clock';

import { hazePixels, hazePoints, THIN_MONTH_COUNT, trendPoints } from './national-plot';
import { pastGeometry } from './past-plot';

const pp = (value: string) => ({ value, unit: 'percentage-points' as const });
const from = instantMilliseconds('2026-01-01T00:00:00Z');
const to = instantMilliseconds('2026-12-31T00:00:00Z');
const span = { from, to, top: 0.3 };
const geometry = pastGeometry({ width: 800, height: 340, ...span });

describe('전국 낙찰 옅은 점 자리', () => {
  test('계약 점을 개찰 밀리초와 %p로 편다', () => {
    const flat = hazePoints([{ openedAt: '2026-03-01T02:00:00Z', aboveFloorPp: pp('0.1200') }]);
    expect([...flat]).toEqual([instantMilliseconds('2026-03-01T02:00:00Z'), 0.12]);
  });

  test('보이는 기간 밖과 세로 위 끝 위의 점은 빼고, 하한선 아래 점은 하한미달 띠 안에 둔다', () => {
    const flat = hazePoints([
      { openedAt: '2026-03-01T02:00:00Z', aboveFloorPp: pp('0.1200') },
      { openedAt: '2025-06-01T02:00:00Z', aboveFloorPp: pp('0.1200') },
      { openedAt: '2026-04-01T02:00:00Z', aboveFloorPp: pp('0.4500') },
      { openedAt: '2026-05-01T02:00:00Z', aboveFloorPp: pp('-0.0200') }
    ]);
    const pixels = hazePixels(flat, geometry, span);
    expect(pixels.length).toBe(4);
    expect(pixels[1]).toBeCloseTo(geometry.yOf(0.12));
    expect(pixels[3]).toBeGreaterThan(geometry.floorY);
    expect(pixels[3]).toBeLessThan(geometry.bandBottom);
  });
});

const line = (months: readonly (readonly [string, string, number])[]) => ({
  token: '육류' as const,
  label: '육류',
  shortLabel: '육류',
  months: months.map(([month, medianPp, count]) => ({ month, medianPp, count }))
});

describe('품목 달 가운데 선 자리', () => {
  test('달 가운데 날짜에 점을 두고, 건수가 적은 달은 속 빈 점이다', () => {
    const { points } = trendPoints(
      line([
        ['2026-02', '0.0400', THIN_MONTH_COUNT - 1],
        ['2026-03', '0.0500', THIN_MONTH_COUNT]
      ]),
      geometry,
      span
    );
    expect(points[0]?.x).toBeCloseTo(geometry.xOf(kstMonthMiddleMilliseconds('2026-02')));
    expect(points.map((point) => point.thin)).toEqual([true, false]);
  });

  test('세로 위 끝을 넘는 달에서 선을 끊고, 보이는 기간 밖 달은 뺀다', () => {
    const { points, segments } = trendPoints(
      line([
        ['2025-06', '0.0400', 9],
        ['2026-02', '0.0400', 9],
        ['2026-03', '0.9000', 9],
        ['2026-04', '0.0500', 9]
      ]),
      geometry,
      span
    );
    expect(points.length).toBe(2);
    expect(segments.map((segment) => segment.length)).toEqual([1, 1]);
  });
});
