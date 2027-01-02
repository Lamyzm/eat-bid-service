import { describe, expect, test } from 'bun:test';

import type { OperatorListedFirm } from '@/api/operator';
import { SEATS_AS_OF, seatAccount } from '@/app/(admin)/admin/seats/__fixtures__/seats';

import {
  CHUNCHEON,
  DAEJEON,
  RULE,
  firm,
  firmListResponse
} from '@/app/(admin)/admin/firms/__fixtures__/firms';
import { placeKey } from '@/app/(admin)/admin/firms/_listed-firm/utils/place';
import { ROWS, type FirmListSearch } from '@/app/(admin)/admin/firms/find/_utils/firm-list-search';
import { headNote, widerSearch } from './conditions';
import { findView, groupingOf, occupiedPlaces, type Grouping } from './find-view';
import { firmRows } from './firm-rows';
import { countsRecommendable, reasonsOf } from './set-aside';

const FIRST: FirmListSearch = {
  group: 'both',
  place: null,
  view: 'list',
  sort: null,
  shown: [],
  contact: [],
  phone: false,
  q: '',
  rows: ROWS
};

const KIMCHI = placeKey(DAEJEON.codeValueId, '김치류');
const GRAIN = placeKey(CHUNCHEON.codeValueId, '곡류');
const IN_CHUNCHEON: Partial<OperatorListedFirm> = {
  mainAreaCodeValueId: CHUNCHEON.codeValueId,
  items: { kind: 'known', items: ['곡류'] }
};
/** 많이 넣고 낙찰도 평균을 넘긴 업체다. */
const WINS: OperatorListedFirm['standing'] = {
  bidsMany: true,
  awardedFew: false,
  awardedPercentOfAverage: 140
};

const GRAIN_TAKEN = occupiedPlaces({
  areaGroups: [],
  occupied: [
    {
      areaCodeValueId: CHUNCHEON.codeValueId,
      item: '곡류',
      accounts: [seatAccount('12', '홍길동'), seatAccount('13', '김가람')]
    }
  ],
  auctionCounts: null,
  asOf: SEATS_AS_OF
});

function view(
  firms: readonly OperatorListedFirm[],
  search: Partial<FirmListSearch> = {},
  {
    grouping = 'ready',
    occupied = new Map()
  }: { grouping?: Grouping; occupied?: ReadonlyMap<string, string> } = {}
) {
  const response = firmListResponse({ firms: [...firms] });
  return findView({
    rows: firmRows(response, null, null),
    grouping,
    reasons: reasonsOf(response),
    occupied,
    contactsRead: true,
    phonesRead: false,
    recommendableCounted: countsRecommendable(response),
    search: { ...FIRST, ...search }
  });
}

const ids = (rows: ReturnType<typeof view>['listed']) =>
  rows.map((row) => row.firm.supplierPartyId);

const money = (amount: string) => ({ awardedAmount: { amount, currency: 'KRW' as const } });

describe('업체 묶음', () => {
  test('묶음마다의 수는 빼 둔 업체를 세지 않는다', () => {
    const { groupCounts } = view([
      firm('1'),
      firm('2', { standing: WINS }),
      firm('3', { standing: { ...WINS, bidsMany: false, awardedFew: true } }),
      firm('4', { setAside: ['customer'] })
    ]);
    expect(groupCounts).toEqual({ both: 1, many: 2, few: 2, all: 3 });
  });

  test('기준을 정하지 않으면 모든 업체만 고를 수 있고 투찰이 많은 순으로 시작한다', () => {
    const grouping = groupingOf(firmListResponse({ rule: null }));
    const found = view(
      [firm('1', { standing: null, bidCount: 10 }), firm('2', { standing: null, bidCount: 20 })],
      { view: 'dots' },
      { grouping }
    );
    expect(grouping).toBe('no-rule');
    expect(found.group).toBe('all');
    expect(found.groupCounts).toEqual({ both: null, many: null, few: null, all: 2 });
    expect(ids(found.listed)).toEqual(['2', '1']);
    expect(found.shape).toBe('list');
  });

  test('높은 투찰을 세기 전에는 낙찰이 적은 묶음 둘을 고를 수 없다', () => {
    const grouping = groupingOf(firmListResponse({ countedHighBidFloorMultiplier: null }));
    const standing = { bidsMany: true, awardedFew: null, awardedPercentOfAverage: null };
    const found = view([firm('1', { standing })], {}, { grouping });
    expect(found.group).toBe('many');
    expect(found.groupCounts).toEqual({ both: null, many: 1, few: null, all: 1 });
    expect(groupingOf(firmListResponse({ rule: RULE }))).toBe('ready');
  });
});

describe('지역·품목', () => {
  const two = [firm('1'), firm('2', IN_CHUNCHEON), firm('3', IN_CHUNCHEON)];

  test('고르지 않으면 업체가 가장 많은 곳에서 시작하고 전체는 겹친 업체를 한 번만 센다', () => {
    const both = firm('4', { items: { kind: 'known', items: ['김치류', '곡류'] } });
    const found = view([...two, both, firm('5')]);
    expect(found.place?.key).toBe(KIMCHI);
    expect(found.free.map(({ name, count }) => [name, count])).toEqual([
      ['대전 김치류', 3],
      ['강원 춘천시 곡류', 2],
      ['대전 곡류', 1]
    ]);
    expect(found.total).toBe(5);
  });

  test('고객이 있는 곳은 따로 모으고 처음에 고르지 않는다', () => {
    const found = view(two, {}, { occupied: GRAIN_TAKEN });
    expect(found.place?.key).toBe(KIMCHI);
    expect(found.occupied).toEqual([
      { key: GRAIN, name: '강원 춘천시 곡류', count: 2, customers: '홍길동, 김가람' }
    ]);
    expect(view(two, { place: GRAIN }, { occupied: GRAIN_TAKEN }).place?.key).toBe(GRAIN);
  });

  test('고른 곳의 업체가 조건에서 모두 빠지면 그곳을 0곳으로 두고 넓힐 길을 낸다', () => {
    const rows = [firm('1'), firm('2', { ...IN_CHUNCHEON, standing: WINS })];
    const found = view(rows, { place: GRAIN });
    expect(found.place).toEqual({
      key: GRAIN,
      name: '강원 춘천시 곡류',
      count: 0,
      customers: null
    });
    expect(found.listed).toEqual([]);
    expect(widerSearch(found)?.change).toEqual({ group: 'all' });
    expect(ids(view(rows, { place: GRAIN, group: 'all' }).listed)).toEqual(['2']);
  });

  test('어느 업체도 넣지 않는 곳이 주소에 있으면 가장 많은 곳에서 시작한다', () => {
    expect(view(two, { place: placeKey(null, 'unknown') }).place?.key).toBe(GRAIN);
  });

  test('품목이나 지역을 모르는 업체도 자리를 잃지 않는다', () => {
    const found = view([
      firm('1', { mainAreaCodeValueId: null, items: { kind: 'unknown' } }),
      firm('2', { items: { kind: 'several' } })
    ]);
    expect(found.free.map(({ name }) => name).toSorted()).toEqual([
      '대전 여러 품목',
      '시·군 미표시 품목 미표시'
    ]);
  });

  test('점 그래프가 그릴 업체에는 그곳의 묶음 밖 업체도 들어 있다', () => {
    const found = view([firm('1'), firm('2', { standing: WINS })], { place: KIMCHI, view: 'dots' });
    expect(ids(found.listed)).toEqual(['1']);
    expect(ids(found.scope)).toEqual(['1', '2']);
    expect(found.shape).toBe('dots');
  });
});

describe('빼 둔 업체', () => {
  const firms = [
    firm('1'),
    firm('2', { setAside: ['customer'] }),
    firm('3', { setAside: ['customer', 'inactive'] })
  ];

  test('까닭을 모두 다시 보이게 해야 목록에 나온다', () => {
    expect(ids(view(firms, { shown: ['customer'] }).listed)).toEqual(['1', '2']);
    expect(ids(view(firms, { shown: ['customer', 'inactive'] }).listed)).toEqual(['1', '2', '3']);
  });

  test('이름으로 찾으면 묶음과 지역에 상관없이 빼 둔 업체도 나온다', () => {
    const other = firm('7', {
      ...IN_CHUNCHEON,
      supplierLabel: '보기 유통',
      standing: WINS,
      setAside: ['declined']
    });
    const found = view([...firms, other], { q: ' 보기유통 ', view: 'dots' });
    expect(ids(found.listed)).toEqual(['7']);
    expect(found.searching).toBe(true);
    expect(found.shape).toBe('list');
  });
});

describe('까닭마다의 업체 수', () => {
  const firms = [
    firm('1'),
    firm('2', { setAside: ['few-recommendable'] }),
    firm('3', { setAside: ['few-recommendable', 'inactive'] }),
    firm('4', { ...IN_CHUNCHEON, setAside: ['few-recommendable'] }),
    firm('5', { standing: WINS, setAside: ['few-recommendable'] })
  ];

  test('고른 묶음과 지역에서 그 까닭 하나를 꺼서 더 나오는 업체만 센다', () => {
    const hidden = view(firms, { place: KIMCHI });
    expect(hidden.reasonCounts?.get('few-recommendable')).toBe(1);
    const shown = view(firms, { place: KIMCHI, shown: ['few-recommendable'] });
    expect(shown.listed.length - hidden.listed.length).toBe(1);
    // 다시 켜면 빠질 업체 수라 그대로다. 까닭이 하나 남은 업체는 이제 그 까닭으로 센다.
    expect(shown.reasonCounts?.get('few-recommendable')).toBe(1);
    expect([hidden, shown].map(({ reasonCounts }) => reasonCounts?.get('inactive'))).toEqual([
      undefined,
      1
    ]);
  });

  test('이름으로 찾으면 뺀 업체도 나와 세지 않는다', () => {
    expect(view(firms, { q: '예시' }).reasonCounts).toBeNull();
  });
});

describe('순서', () => {
  const firms = [
    firm('1', { standing: null, bidCount: 900 }),
    firm('2', { standing: { bidsMany: true, awardedFew: true, awardedPercentOfAverage: 60 } }),
    firm('3', { standing: { bidsMany: true, awardedFew: true, awardedPercentOfAverage: 20 } })
  ];
  const all = { group: 'all' } as const;

  test('처음에는 평균보다 낙찰이 적은 업체부터고 견줄 수 없는 업체는 맨 뒤다', () => {
    expect(ids(view(firms, all).listed)).toEqual(['3', '2', '1']);
  });

  test('평균이 기준보다 작은 업체는 퍼센트가 낮아도 맨 뒤다', () => {
    const small = firm('4', {
      averageAwardCount: '0.4',
      awardedCount: 0,
      standing: { bidsMany: false, awardedFew: false, awardedPercentOfAverage: 0 }
    });
    expect(ids(view([small, ...firms], all).listed).slice(0, 2)).toEqual(['3', '2']);
  });

  test('처음 순서는 이름 옆에 적고 바꾼 순서는 적지 않는다', () => {
    expect(headNote(view(firms, all))).toBe('참여 업체 평균보다 낙찰이 적은 순');
    expect(headNote(view(firms, { ...all, sort: { key: 'bids', descending: true } }))).toBeNull();
  });

  test('추천이 나오는 공고 비율로 세우고, 아직 세지 않은 결과면 처음 순서로 둔다', () => {
    const sort = { key: 'recommendable', descending: true } as const;
    const rows = [
      firm('1', { recommendableBids: { bidCount: 120, unknownFloorBidCount: 0 } }),
      firm('2', { recommendableBids: null }),
      firm('3', { recommendableBids: { bidCount: 399, unknownFloorBidCount: 0 } })
    ];
    expect(ids(view(rows, { sort }).listed)).toEqual(['3', '1', '2']);
    const uncounted = rows.map((row) => ({ ...row, recommendableBids: null }));
    expect(view(uncounted, { sort }).sort).toEqual({ key: 'share', descending: false });
  });

  test('거꾸로 세워도 견줄 수 없는 업체는 맨 뒤에 남는다', () => {
    const sort = { key: 'share', descending: true } as const;
    expect(ids(view(firms, { ...all, sort }).listed)).toEqual(['2', '3', '1']);
  });

  test('낙찰 금액은 자릿수가 커도 수로 견준다', () => {
    const rows = [
      firm('1', money('900000000')),
      firm('2', money('10000000000')),
      firm('3', { awardedAmount: null })
    ];
    const sort = { key: 'amount', descending: true } as const;
    expect(ids(view(rows, { sort }).listed)).toEqual(['2', '1', '3']);
  });
});
