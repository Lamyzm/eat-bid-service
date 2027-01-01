import { describe, expect, test } from 'bun:test';

import { FLOOR_PLACE, floorTrack } from './floor-track';

const auction = {
  floor: '89.4100',
  winning: '89.6300',
  mine: '90.0700',
  isMineBelowFloor: false,
  eatbid: { rate: '89.5200', amount: '5000000.00', isBelowFloor: false },
  isMineWinning: false
};
const placeOf = (input: Partial<typeof auction> = {}) =>
  Object.fromEntries(
    (floorTrack({ ...auction, ...input })?.dots ?? []).map(({ tone, place }) => [tone, place])
  );

describe('표 한 줄의 짧은 자', () => {
  test('하한에서 떨어진 거리로 세워 여러 공고를 위아래로 견준다', () => {
    const place = placeOf();
    expect(place['winning']).toBeCloseTo(FLOOR_PLACE + 0.1);
    expect(place['mine']).toBeCloseTo(FLOOR_PLACE + 0.3);
    expect(place['eatbid']).toBeCloseTo(FLOOR_PLACE + 0.05);
    expect(floorTrack(auction)?.room).toBeCloseTo(0.1);
  });

  test('자를 넘는 값은 끝에 서서 넘은 쪽을 말하고, 하한보다 낮은 값은 따로 표시한다', () => {
    const track = floorTrack({ ...auction, mine: '8.8000', isMineBelowFloor: true });
    expect(track?.dots.find(({ tone }) => tone === 'mine')).toEqual({
      tone: 'mine',
      place: 0,
      isBelowFloor: true,
      beyond: 'below'
    });
    const beyond = (mine: string) =>
      floorTrack({ ...auction, mine })?.dots.find(({ tone }) => tone === 'mine')?.beyond;
    expect(placeOf({ mine: '99.0000' })['mine']).toBe(1);
    expect(beyond('99.0000')).toBe('above');
    expect(beyond('89.0000')).toBeNull();
  });

  test('하한에 몇 원 모자라 %가 하한과 같은 값은 하한 자리에 서고 서버 판정대로 속을 비운다', () => {
    const at = { rate: auction.floor, amount: '4990000.00', isBelowFloor: true };
    const dots = floorTrack({
      ...auction,
      mine: auction.floor,
      isMineBelowFloor: true,
      eatbid: at
    })?.dots;
    expect(dots?.map(({ tone, place, isBelowFloor }) => [tone, place, isBelowFloor])).toEqual([
      ['mine', FLOOR_PLACE, true],
      ['winning', expect.any(Number), false],
      ['eatbid', FLOOR_PLACE, true]
    ]);
  });

  test('내 값이 낙찰값이면 낙찰 점 하나가 둘을 말한다', () => {
    expect(Object.keys(placeOf({ isMineWinning: true })).toSorted()).toEqual(['eatbid', 'winning']);
  });

  test('하한을 모르는 공고는 견줄 기준이 없어 그리지 않는다', () => {
    expect(floorTrack({ ...auction, floor: null })).toBeNull();
  });
});
