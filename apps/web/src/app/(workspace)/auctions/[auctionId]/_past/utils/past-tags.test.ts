import { describe, expect, test } from 'bun:test';

import { LOOKS } from '@/app/(workspace)/auctions/[auctionId]/_utils/plot-look';
import { rateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

import { PAST_PLOT_HEIGHT, pastScale } from './past-scale';
import type { PastSeries } from './past-series';
import { pastTags } from './past-tags';

const round = {
  auctionId: '1',
  floorRate: '90',
  cohort: '90',
  floor: rateOf('89.100'),
  win: { party: null, name: '다라유통', rate: rateOf('89.190') },
  points: null
} as unknown as Round;
/** 방식 셋과 업체 셋을 모두 켠 만큼이다. */
const series = Array.from(
  { length: 8 },
  (_, index): PastSeries => ({
    key: `line-${index}`,
    name: `줄 ${index}`,
    look: LOOKS.mine,
    joined: true,
    rateOf: () => rateOf(`89.${200 + index * 3}`),
    tagOf: () => `줄 ${index}`
  })
);
const scale = pastScale({ rounds: [round], height: PAST_PLOT_HEIGHT });
const tagsIn = (room: number) => pastTags({ scale, round, series, floor: true, room });
const gapsOf = (tags: ReturnType<typeof tagsIn>) =>
  tags.slice(1).map((tag, index) => tag.at - (tags[index]?.at ?? 0));

describe('고른 공고의 값표', () => {
  test('방식 셋과 업체 셋을 켜도 그림 아래 빈 자리까지 써서 값표가 포개지지 않는다', () => {
    const tags = tagsIn(PAST_PLOT_HEIGHT + 84);
    expect(tags).toHaveLength(9);
    expect(Math.min(...gapsOf(tags))).toBeGreaterThanOrEqual(23);
    expect(tags.at(-1)!.at).toBeLessThanOrEqual(PAST_PLOT_HEIGHT + 84 - 12);
  });

  test('자리가 모자라면 포개지 않고 뒤 차례의 값표를 빼며 하한은 남긴다', () => {
    const tags = tagsIn(PAST_PLOT_HEIGHT);
    expect(tags).toHaveLength(6);
    expect(tags.map(({ key }) => key)).toContain('floor');
    expect(tags.map(({ key }) => key)).not.toContain('line-7');
    expect(
      tagsIn(66)
        .map(({ key }) => key)
        .toSorted()
    ).toEqual(['line-0', 'line-1']);
    expect(Math.min(...gapsOf(tags))).toBeGreaterThanOrEqual(23);
  });

  test('위에 날짜를 적을 높이를 비우면 값표가 그 아래에서 시작하고 포개지지 않는다', () => {
    const top = 20;
    const room = PAST_PLOT_HEIGHT;
    const tags = pastTags({ scale, round, series, floor: true, room, top });
    expect(tags[0]!.at).toBeGreaterThanOrEqual(top + 12);
    expect(tags.at(-1)!.at).toBeLessThanOrEqual(room - 12);
    expect(Math.min(...gapsOf(tags))).toBeGreaterThanOrEqual(23);
  });
});
