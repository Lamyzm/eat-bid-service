import { describe, expect, test } from 'bun:test';

import { bid, profile, rate } from '../__fixtures__/firm-profile';
import { presentFirmBids } from '../_bids/utils/present-firm-bids';
import { presentFirmValues } from '../_values/utils/present-firm-values';
import {
  presentHeading,
  presentItems,
  presentMonths,
  presentScope,
  presentSummary,
  presentWinners
} from './present-firm';

const none = new Map<string, string>();

describe('업체 상세 머리·범위·요약(#1005)', () => {
  test('머리는 실명과 주로 낸 지역 링크, 마지막 투찰·이전 이름을 싣고 남의 업체에는 내 사업장 표지가 없다', () => {
    const heading = presentHeading(profile, none);
    expect(heading.name).toBe('가람축산');
    expect(heading.mine).toBeNull();
    expect(heading.mainArea).toEqual({ text: '경남 양산시', href: '/analysis?r=7651' });
    expect(heading.facts).toEqual([
      { term: '마지막 투찰', detail: '11-25' },
      { term: '이전 이름', detail: '가람식품' }
    ]);
    expect(presentHeading(profile, new Map([['3234', '사업장 1']])).mine).toBe('사업장 1');
  });

  test('묶음 칩은 두 축을 아는 묶음만 주소로 고르고 맨 뒤에 모든 묶음이며, 고른 묶음은 응답 범위와 견준다', () => {
    const scope = presentScope(profile);
    expect(scope.bundles.map((chip) => [chip.label, chip.current])).toEqual([
      ['최저가 낙찰하한율 88.000% 249건', true],
      ['최저가 낙찰하한율 90.000% 63건', false],
      ['모든 묶음 316건', false]
    ]);
    expect(scope.bundles[1]?.href).toBe('/firms/3234?period=12m&awardMethod=31&floorRate=90.000');
    expect(scope.periods.map((chip) => chip.href)).toEqual([
      '/firms/3234?period=12m&awardMethod=31&floorRate=88.000',
      '/firms/3234?period=24m&awardMethod=31&floorRate=88.000'
    ]);
    expect(scope.widenedNote).toBeNull();
    expect(
      presentScope({ ...profile, scope: { ...profile.scope, period: '24m', widened: true } })
        .widenedNote
    ).toBe('지난 1년에 넣은 공고가 없어서 2년 기준으로 보여 드려요.');
  });

  test('낙찰이 5건 아래면 낙찰 값을 늘어놓고 5건부터는 가운데값이며 참여는 보통 참여 N곳이다', () => {
    const rows = [
      bid(1, { result: 'awarded', value: '88.0290' }),
      bid(2, { result: 'awarded', value: '88.0314' }),
      bid(3, { result: 'below-floor' })
    ];
    const few = presentSummary(profile, rows);
    expect(few.auctionNumber).toBe('249');
    expect(few.stats).toEqual([
      { term: '낙찰', detail: '3건' },
      { term: '낙찰 값', detail: '88.029%, 88.031%' },
      { term: '하한미달', detail: '111건' },
      { term: '보통 참여', detail: '66곳' }
    ]);
    const many = presentSummary(
      {
        ...profile,
        summary: { ...profile.summary, results: { ...profile.summary.results, awarded: 7 } }
      },
      rows
    );
    expect(many.stats[1]).toEqual({ term: '낙찰 값', detail: '가운데 88.031%' });
    expect(few.basis.at(-1)).toEqual({ term: '기준', detail: '12-11 20:40' });
  });

  test('달 막대는 해가 바뀌는 달에 해를 붙이고 품목은 모름을 맨 아래에 둔다', () => {
    expect(presentMonths(profile).bars.map((bar) => bar.label)).toEqual([
      '12월',
      '26년 1월',
      '2월'
    ]);
    const items = presentItems(profile);
    expect(items.note).toBe('2026-09부터 공고 131건');
    expect(items.bars.map((bar) => [bar.label, bar.percent])).toEqual([
      ['농산물', 100],
      ['모름', 60]
    ]);
  });

  test('가져간 업체에 내 사업장이 있으면 줄을 빼지 않고 사업장 이름과 표지로 두며 링크를 걸지 않는다', () => {
    const lines = presentWinners(profile, new Map([['9002', '사업장 2']]));
    expect(lines.map((line) => [line.name, line.mine, line.href])).toEqual([
      ['나래유통', false, '/firms/9001'],
      ['사업장 2', true, null]
    ]);
  });
});

describe('넣은 공고 표·넣은 값 그림(#1005)', () => {
  test('하한미달 줄은 낙찰과 차이를 비우고 결과 칸에 하한보다 얼마나 아래였는지 쓴다', () => {
    const view = presentFirmBids({
      rows: [
        bid(1),
        bid(2, { result: 'below-floor', value: '88.0320', dayFloorBidRate: rate('88.3050') }),
        bid(3, { result: 'not-awarded', awardedBidRate: null, winner: null })
      ],
      totalCount: 3,
      asOf: profile.meta.asOf,
      mine: none
    });
    expect(view.rows.map((row) => [row.valueText, row.resultText, row.gapText])).toEqual([
      ['88.031%', '하한 위', '+0.662%p'],
      ['88.032%', '하한보다 0.273%p 아래', '–'],
      ['88.031%', '유찰', '–']
    ]);
    expect(view.truncatedNote).toBeNull();
  });

  test('서버가 더 가진 줄이 있으면 표가 전부가 아니라고 한 줄로 말한다', () => {
    const view = presentFirmBids({
      rows: [bid(1)],
      totalCount: 2400,
      asOf: profile.meta.asOf,
      mine: none
    });
    expect(view.truncatedNote).toBe('최근 1건만 보여요. 전체는 2,400건이에요.');
  });

  test('넣은 공고가 5건 아래면 그림을 빼고, 5건부터 하한선과의 차이(%p)로 점을 찍으며 하한선 0이 늘 범위 안이다', () => {
    expect(presentFirmValues([bid(1), bid(2)], profile.meta.asOf).tooFew).toBe(true);
    const rows = [
      bid(1, {
        result: 'awarded',
        openedAt: '2026-11-20T01:00:00Z',
        value: '88.0400',
        dayFloorBidRate: rate('88.0000')
      }),
      bid(2, {
        result: 'below-floor',
        openedAt: '2026-10-02T01:00:00Z',
        value: '87.9000',
        dayFloorBidRate: rate('88.0000')
      }),
      ...[3, 4, 5, 6].map((id) =>
        bid(id, {
          openedAt: `2026-10-0${id}T01:00:00Z`,
          value: '88.1000',
          dayFloorBidRate: rate('88.0000')
        })
      )
    ];
    const view = presentFirmValues(rows, profile.meta.asOf);
    expect(view.tooFew).toBe(false);
    expect(view.points).toHaveLength(6);
    expect(view.counts).toEqual({ awarded: 1, above: 4, below: 1, other: 0 });
    expect(view.bottom).toBeLessThan(-0.1 + 1e-9);
    expect(view.top).toBeGreaterThanOrEqual(0.1);
    expect(view.points.find((point) => point.id === '2')?.tip.lines[1]).toBe(
      '하한보다 0.100%p 아래'
    );
    expect(view.bins.reduce((sum, bin) => sum + bin.count, 0)).toBe(6);
  });

  test('표본이 적으면 끝 점을 자르지 않아 멀리 떨어진 값도 그림 안에 든다', () => {
    const rows = ['88.0', '88.1', '88.2', '88.3', '89.5'].map((value, index) =>
      bid(index + 1, {
        value,
        openedAt: `2026-10-0${index + 1}T01:00:00Z`,
        dayFloorBidRate: rate('88.0000')
      })
    );
    const view = presentFirmValues(rows, profile.meta.asOf);
    expect(view.outside).toBe(0);
    expect(view.top).toBeGreaterThanOrEqual(1.5);
  });
});
