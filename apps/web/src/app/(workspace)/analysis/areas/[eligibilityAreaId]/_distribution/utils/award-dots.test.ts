import { describe, expect, test } from 'bun:test';

import { awardAxis, awardPlotModel, overTopCount, topPp, type AwardDotSource } from './award-dots';

const award = (id: string, at: number, gapPp: string): AwardDotSource => ({
  auctionId: id,
  at,
  gapPp,
  dateText: '11.24',
  gapText: '+0.040%p',
  schoolName: '어방초등학교'
});

describe('지역 낙찰 점 그림 좌표(award-dots)', () => {
  test('세로 위 끝은 점의 95%가 드는 가장 낮은 칸이라 멀리 떨어진 몇 건이 축을 늘리지 않는다', () => {
    expect(topPp(['0.0200', '0.2500'])).toBe(0.3);
    expect(topPp(['0.0200', '0.7000'])).toBe(0.9);
    expect(topPp(['9.0000'])).toBe(3);
    expect(topPp([])).toBe(0.3);
    const many = [
      ...Array.from({ length: 96 }, () => '0.0500'),
      '1.2000',
      '1.4000',
      '2.0000',
      '2.5000'
    ];
    expect(topPp(many)).toBe(0.3);
  });

  test('가로축은 기간 첫날 KST 자정부터 끝날 다음 자정까지이고 달 눈금은 그 달 가운데의 `N월`이다', () => {
    const axis = awardAxis('2025-11-25', '2026-11-24');
    expect(axis.ticks.map((tick) => tick.label)).toEqual([
      '12월',
      '1월',
      '2월',
      '3월',
      '4월',
      '5월',
      '6월',
      '7월',
      '8월',
      '9월',
      '10월',
      '11월'
    ]);
    expect(axis.to - axis.from).toBe(365 * 86_400_000);
  });

  test('위 끝을 넘는 낙찰 점은 그리지 않고 건수로 센다', () => {
    const span = { from: 0, to: 10 * 86_400_000, top: 0.3 };
    const awards = [award('1', 86_400_000, '0.0300'), award('2', 2 * 86_400_000, '0.9000')];
    const model = awardPlotModel({
      width: 600,
      ...span,
      ticks: [],
      awards,
      mine: [],
      showAwards: true,
      medianPp: '0.0360'
    });
    expect(model.dots.map((dot) => dot.id)).toEqual(['1']);
    expect(overTopCount(awards, span)).toBe(1);
    expect(model.medianY).not.toBeNull();
  });

  test('내 점은 낙찰 점 뒤에 그려 겹쳐도 가려지지 않고 하한선 아래 값은 하한미달로 표시한다', () => {
    const model = awardPlotModel({
      width: 600,
      from: 0,
      to: 10 * 86_400_000,
      top: 0.3,
      ticks: [],
      awards: [award('1', 86_400_000, '0.0300')],
      mine: [
        {
          key: 'a',
          businessId: '20',
          businessName: '오뚜기축산',
          at: 86_400_000,
          gapPp: '-0.0400',
          dateText: '11.24',
          gapText: '−0.040%p',
          won: false
        }
      ],
      showAwards: true,
      medianPp: null
    });
    expect(model.dots.map((dot) => dot.kind)).toEqual(['award', 'mine']);
    const mine = model.dots[1];
    expect(mine?.kind === 'mine' && mine.below).toBe(true);
    // 같은 날 두 점은 옆으로 벌려 둘로 보인다.
    expect(model.dots[0]?.x).not.toBe(model.dots[1]?.x);
  });

  test('낙찰 값을 끄면 내 점만 남는다', () => {
    const model = awardPlotModel({
      width: 600,
      from: 0,
      to: 10 * 86_400_000,
      top: 0.3,
      ticks: [],
      awards: [award('1', 86_400_000, '0.0300')],
      mine: [],
      showAwards: false,
      medianPp: null
    });
    expect(model.dots).toEqual([]);
  });
});
