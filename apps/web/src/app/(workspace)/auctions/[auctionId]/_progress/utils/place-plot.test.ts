import { describe, expect, test } from 'bun:test';

import { rateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

import { placePlot, placeRounds } from './place-plot';

function round(auctionId: string, month: number, changes: Partial<Round> = {}): Round {
  return {
    auctionId,
    openedAt: `2026-${String(month).padStart(2, '0')}-24T01:00:00Z`,
    monthDay: `${month}월 24일`,
    month,
    items: ['육류'],
    floorRate: '90',
    cohort: '육류|90',
    baseAmount: '5680000',
    floor: rateOf('89.727'),
    win: { party: '1', name: '참빛축산', rate: rateOf('89.876') },
    failed: false,
    bidderCount: 27,
    points: null,
    ...changes
  };
}
const mark = (key: string, text: string) => ({ key, rate: rateOf(text), isOffer: true });
const SIZE = { width: 460, height: 380 };

describe('이번 값과 지난 낙찰을 견주는 그림', () => {
  test('하한율이 다르거나 낙찰값을 모르는 공고는 견주지 않는다', () => {
    const rounds = [
      round('1', 9, { floorRate: '88' }),
      round('2', 10, { win: null }),
      round('3', 11)
    ];
    expect(placeRounds(rounds, '90').map(({ key }) => key)).toEqual(['3']);
  });

  test('한 달에 두 번 낸 학교는 날짜로 부른다', () => {
    expect(placeRounds([round('1', 10), round('2', 11)], '90').map(({ name }) => name)).toEqual([
      '10월',
      '11월'
    ]);
    const twice = [round('1', 11, { monthDay: '11월 3일' }), round('2', 11)];
    expect(placeRounds(twice, '90').map(({ name }) => name)).toEqual(['11.3', '11.24']);
  });

  test('자릿수를 빠뜨린 값은 왼쪽 끝에 서고 나머지의 간격은 그대로다', () => {
    const rounds = placeRounds([round('1', 10), round('2', 11)], '90');
    const plot = (marks: readonly ReturnType<typeof mark>[]) =>
      placePlot({ ...SIZE, rounds, marks, standingKey: 'a' });
    const alone = plot([mark('a', '89.804')]);
    const withFar = plot([mark('a', '89.804'), mark('b', '8.981')]);
    expect(withFar?.standing?.x).toBe(alone?.standing?.x ?? Number.NaN);
    expect(withFar?.others).toEqual([{ key: 'b', x: 40 }]);
  });

  test('낮은 칸에서는 오래된 공고부터 빼고 이번 줄은 늘 남긴다', () => {
    const rounds = placeRounds(
      [6, 7, 8, 9, 10, 11].map((month) => round(String(month), month)),
      '90'
    );
    const low = placePlot({ width: 300, height: 110, rounds, marks: [], standingKey: null });
    expect(low?.rows.map(({ name }) => name)).toEqual(['10월', '11월']);
    expect(low?.nowY).toBeGreaterThan(low?.rows.at(-1)?.y ?? 0);
  });

  test('지난 공고도 이번 값도 없으면 그리지 않는다', () => {
    expect(placePlot({ ...SIZE, rounds: [], marks: [], standingKey: null })).toBeNull();
  });
});
