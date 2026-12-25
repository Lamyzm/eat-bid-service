import { describe, expect, test } from 'bun:test';

import { bidAppears, placedBids, stageAt, stageProgress, timelineOf } from './timeline';

const usual = timelineOf({ bidCount: 40, withDraw: true, awarded: true });

describe('재생 시각표', () => {
  test('네 단계가 이어지고 가장 긴 재생도 20초를 넘지 않는다', () => {
    expect(usual.stages.map(({ label }) => label)).toEqual([
      '넣은 값',
      '고른 번호',
      '하한',
      '낙찰'
    ]);
    for (const [index, stage] of usual.stages.entries())
      expect(stage.start).toBe(usual.stages[index - 1]?.end ?? 0);
    const longest = timelineOf({ bidCount: 2_000, withDraw: true, awarded: true });
    expect(longest.end).toBeLessThan(20_000);
  });

  test('후보 금액이 없으면 세 단계이고, 낙찰 표시가 없으면 마지막 단계에 갈 수 없다', () => {
    const plain = timelineOf({ bidCount: 40, withDraw: false, awarded: false });
    expect(plain.stages.map(({ label, reachable }) => [label, reachable])).toEqual([
      ['넣은 값', true],
      ['하한', true],
      ['결과 모름', false]
    ]);
    expect(plain.end).toBe(plain.awardStart);
  });

  test('단계를 누르면 멈추는 끝 장면은 그 단계에 든다', () => {
    for (const stage of usual.stages) expect(stageAt(usual, stage.end)).toBe(stage);
    expect(stageAt(usual, usual.drawStart + 1).name).toBe('draw');
    expect(stageProgress(usual.stages[0]!, usual.drawStart / 2)).toBeCloseTo(0.5);
  });

  test('장면은 결정한 차례대로 온다', () => {
    const { drawEnd, planned, floorLine, belowFloor, awardStart } = usual;
    const { awardRing, headline, roster, pullBack, end } = usual;
    const order = [drawEnd, planned, floorLine, belowFloor, awardStart];
    const award = [awardRing, headline, roster, pullBack, end];
    expect([...order, ...award]).toEqual([...order, ...award].toSorted((a, b) => a - b));
  });

  test('점은 차례대로 찍히고 다 찍히면 업체 수와 같다', () => {
    expect(placedBids(usual, 40, 0)).toBe(0);
    expect(placedBids(usual, 40, bidAppears(usual, 40, 10))).toBe(10);
    expect(placedBids(usual, 40, usual.bidsPlaced)).toBe(40);
    expect(placedBids(usual, 40, usual.end)).toBe(40);
  });
});
