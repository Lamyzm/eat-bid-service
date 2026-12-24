import { describe, expect, test } from 'bun:test';

import { bid, profile, rate } from '../__fixtures__/firm-profile';
import { presentFirmBids } from '../_bids/utils/present-firm-bids';
import { presentFirmValues } from '../_values/utils/present-firm-values';
import {
  presentHeading,
  presentItems,
  presentMonths,
  presentScope,
  presentSummary
} from './present-firm';
import { presentSchools, presentWinners } from '../_rail/utils/present-rail';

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

  test('요약 상자는 낙찰·낙찰 값·보통 참여 셋이고, 낙찰이 5건 아래면 값을 늘어놓고 5건부터는 낙찰 값 가운데를 큰 숫자로 둔다', () => {
    const rows = [
      bid(1, { result: 'awarded', value: '88.0290' }),
      bid(2, { result: 'awarded', value: '88.0314' }),
      bid(3, { result: 'below-floor' })
    ];
    const few = presentSummary(profile, rows);
    expect(few.auctionNumber).toBe('249');
    expect(few.failedText).toBe('그중 유찰 0건');
    expect(few.cells).toEqual([
      { kind: 'number', term: '낙찰', number: '3', unit: '건' },
      { kind: 'text', term: '낙찰 값', text: '88.029% · 88.031%' },
      { kind: 'number', term: '보통 참여', number: '66', unit: '곳' }
    ]);
    const many = presentSummary(
      {
        ...profile,
        summary: { ...profile.summary, results: { ...profile.summary.results, awarded: 7 } }
      },
      rows
    );
    expect(many.cells[1]).toEqual({
      kind: 'number',
      term: '낙찰 값 가운데',
      number: '88.031',
      unit: '%'
    });
    expect(few.basis.map((item) => item.term)).toEqual([
      '개찰 기간',
      '이 묶음 공고',
      '모든 묶음 공고',
      '기준'
    ]);
    expect(few.basis.at(-1)).toEqual({ term: '기준', detail: '12-11 20:40' });
    // 업체 회차 build 뒤에 결과를 수집했으면 그 시각이 기준이다(#1359).
    const collected = { resultsThrough: '2026-12-12T05:10:00Z', publicationsAfterBuild: 3 };
    const later = presentSummary({ ...profile, meta: { ...profile.meta, collected } }, rows);
    expect(later.basis.at(-1)).toEqual({ term: '기준', detail: '12-12 14:10' });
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

  test('가져간 업체의 낙찰 값은 서버가 센 값을 쓰고, 5건부터 가운데이며 아래면 늦은 값을 늘어놓는다(#1118)', () => {
    const winner = (
      awardedBidRate: NonNullable<(typeof profile.topWinners)[number]['awardedBidRate']>
    ) => ({
      ...profile,
      topWinners: [
        { supplierPartyId: '9001', name: '나래유통', auctionCount: 1200, awardedBidRate }
      ]
    });
    const many = winner({
      median: rate('87.300'),
      sampleCount: 1180,
      latest: [rate('87.100'), rate('87.500'), rate('87.200')]
    });
    expect(presentWinners(many, none)[0]?.valueText).toBe('낙찰 값 가운데 87.300%');
    const two = winner({
      median: rate('87.100'),
      sampleCount: 2,
      latest: [rate('87.300'), rate('87.100')]
    });
    expect(presentWinners(two, none)[0]?.valueText).toBe('낙찰 값 87.300% · 87.100%');
    const unknown = winner({ median: null, sampleCount: 0, latest: [] });
    expect(presentWinners(unknown, none)[0]?.valueText).toBeNull();
    expect(presentWinners(profile, none)[0]?.valueText).toBeNull();
  });

  test('자주 넣은 학교는 서버가 실은 마지막 개찰일을 쓰고, 싣지 않았으면 날을 쓰지 않는다(#1118)', () => {
    const [school] = profile.topOrganizations;
    if (school === undefined) throw new Error('fixture에 학교가 없다');
    const dated = {
      ...profile,
      topOrganizations: [{ ...school, lastOpenedAt: '2026-11-24T01:00:00Z' }]
    };
    expect(presentSchools(dated)[0]).toMatchObject({
      organizationId: '41',
      detail: '넣은 공고 7건 · 낙찰 0건 · 마지막 11-24'
    });
    expect(presentSchools(profile)[0]?.detail).toBe('넣은 공고 7건 · 낙찰 0건');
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

  test('넣은 공고가 5건 아래면 그림을 빼고, 5건부터 넣은 값(기초금액 대비 %)으로 점을 찍으며 짚은 점은 그 공고 하한선을 갖는다', () => {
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
    // 값 87.9~88.1%를 0.5% 눈금으로 넓힌다(87.5~88.5, 1% 폭).
    expect(view.bottom).toBe(87.5);
    expect(view.top).toBe(88.5);
    const below = view.points.find((point) => point.id === '2');
    expect(below?.value).toBeCloseTo(87.9, 6);
    expect(below?.floor).toBeCloseTo(88, 6);
    expect(below?.floorText).toBe('10-02 공고 하한선 88.000%');
    expect(below?.tip.lines).toEqual([
      '넣은 값 87.900%',
      '하한선 88.000%',
      '하한보다 0.100%p 아래'
    ]);
    expect(view.mostBin?.count).toBe(4);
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
    expect(view.top).toBeGreaterThanOrEqual(89.5);
  });
});
