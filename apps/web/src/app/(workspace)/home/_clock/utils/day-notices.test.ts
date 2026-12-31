import { describe, expect, test } from 'bun:test';

import { openedRow, value, waitingRow } from '@/app/(workspace)/home/__fixtures__/home';
import { closingRow, kst, openAuction } from '@/app/(workspace)/home/__fixtures__/notices';
import {
  dayNotices,
  otherOpenings,
  type DayNoticesInput,
  type EnteredAuction
} from './day-notices';
import { noticeWord } from './notice-word';

const NOW = Date.parse(kst(10, 42));
const read = (input: Partial<DayNoticesInput> = {}) =>
  dayNotices({
    now: NOW,
    listed: [],
    rows: [],
    countedHours: [],
    entered: null,
    states: null,
    ...input
  });
const entered = (auctionId: string, amounts: EnteredAuction['amounts']) =>
  new Map([
    [
      auctionId,
      {
        auctionId,
        businessIds: (amounts ?? []).map(({ businessId }) => businessId),
        observedAt: kst(9),
        amounts
      } as EnteredAuction
    ]
  ]);

describe('시계 칸의 하루 공고', () => {
  test('마감이 이른 공고부터고, 마감 시각을 모르는 공고는 뺀다', () => {
    const notices = read({
      listed: [
        openAuction('1', kst(16)),
        openAuction('2', kst(10, 0, '2026-11-24'), { closesAt: kst(14) }),
        openAuction('3', kst(15), { closesAt: null }),
        openAuction('4', kst(15), { opensAt: null, closesAt: kst(13) })
      ]
    });
    expect(
      notices.map(({ auctionId, closesAt, opensAt }) => [auctionId, closesAt, opensAt])
    ).toEqual([
      ['4', kst(13), null],
      ['2', kst(14), kst(10, 0, '2026-11-24')],
      ['1', kst(15), kst(16)]
    ]);
  });

  test('화면을 켜 둔 사이 마감이 지난 공고는 내가 넣었을 때만 남는다', () => {
    const listed = [
      openAuction('1', kst(11)),
      openAuction('2', kst(11)),
      openAuction('3', kst(12))
    ];
    const mine = entered('2', [{ businessId: '1', ...value('90.0311') }]);
    expect(
      read({ listed, entered: mine }).map(({ auctionId, isOpen }) => [auctionId, isOpen])
    ).toEqual([
      ['2', false],
      ['3', true]
    ]);
  });

  test('목록과 내 줄에 함께 있는 공고는 한 줄이고 넣은 값이 붙는다', () => {
    const notices = read({
      listed: [openAuction('1', kst(14))],
      rows: [
        closingRow(waitingRow({ auctionId: '1', businessId: '1', openedAt: kst(14) })),
        closingRow(waitingRow({ auctionId: '1', businessId: '2', openedAt: kst(14) })),
        closingRow(waitingRow({ auctionId: '9', businessId: '1', openedAt: kst(11) }))
      ]
    });
    expect(notices.map(({ auctionId, isOpen, bids }) => [auctionId, isOpen, bids.length])).toEqual([
      ['9', false, 1],
      ['1', true, 2]
    ]);
  });

  test('넣을 공고 목록에 없는 내 공고는 마감한 뒤에, 그 시각의 넣을 공고도 모두 마감했을 때 나온다', () => {
    const rows = [
      // 아직 마감하지 않았다.
      closingRow(waitingRow({ auctionId: '7', openedAt: kst(14) })),
      // 10시 10분에 마감했다.
      closingRow(waitingRow({ auctionId: '8', openedAt: kst(11, 10) })),
      closingRow(waitingRow({ auctionId: '9', openedAt: kst(10) }))
    ];
    const ids = (input: Partial<DayNoticesInput>) =>
      read({ rows, ...input }).map(({ auctionId }) => auctionId);
    expect(ids({})).toEqual(['9', '8']);
    expect(ids({ listed: [openAuction('1', kst(11, 50))] })).toEqual(['9', '1']);
    expect(ids({ countedHours: [10] })).toEqual(['9']);
  });

  test('넣은 공고 조회의 값과 홈 줄의 값은 사업장마다 하나로 합친다', () => {
    const [notice] = read({
      listed: [openAuction('1', kst(14))],
      rows: [
        closingRow(
          waitingRow({
            auctionId: '1',
            businessId: '1',
            openedAt: kst(14),
            state: { submitted: null }
          })
        )
      ],
      entered: entered('1', [
        { businessId: '1', ...value('90.0311') },
        { businessId: '2', ...value('90.0525') }
      ])
    });
    expect(notice?.bids).toEqual([
      { businessId: '1', rate: '90.0311', amount: '5000000.00', result: null },
      { businessId: '2', rate: '90.0525', amount: '5000000.00', result: null }
    ]);
  });

  test('개찰 시각이 지났는데 명단이 없으면 명단을 기다리는 공고다', () => {
    const rows = [closingRow(waitingRow({ auctionId: '1', openedAt: kst(10) }))];
    expect(read({ rows })[0]?.result).toEqual({ result: 'roster-pending', rank: null });
  });

  test('결과는 낙찰을 앞세우고, 하한 위면 가장 앞선 순위로 말한다', () => {
    const at = { openedAt: kst(10) };
    const words = read({
      rows: [
        openedRow({ auctionId: '1', ...at, state: { result: 'won' } }),
        openedRow({ auctionId: '2', businessId: '1', ...at, state: { rank: { rank: 7, of: 40 } } }),
        openedRow({ auctionId: '2', businessId: '2', ...at, state: { rank: { rank: 3, of: 40 } } }),
        openedRow({ auctionId: '3', ...at, state: { result: 'below-floor' } })
      ].map((row) => closingRow(row))
    }).map((notice) => noticeWord(notice, true));
    expect(words).toEqual([
      { text: '낙찰', tone: 'won' },
      { text: '3등', tone: 'quiet' },
      { text: '하한미달', tone: 'quiet' }
    ]);
  });

  test('등수는 하한 위인 사업장의 것만 쓰고, 결과는 넣은 값을 다시 읽어도 사업장마다 남는다', () => {
    const at = { auctionId: '1', openedAt: kst(10) };
    const [notice] = read({
      rows: [
        openedRow({
          ...at,
          businessId: '1',
          state: { result: 'below-floor', rank: { rank: 1, of: 40 } }
        }),
        openedRow({ ...at, businessId: '2', state: { rank: { rank: 7, of: 40 } } })
      ].map((row) => closingRow(row)),
      entered: entered('1', [{ businessId: '2', ...value('90.0525') }])
    });
    expect(notice?.result).toEqual({ result: 'above-floor', rank: 7 });
    expect(notice?.bids.map(({ businessId, result }) => [businessId, result])).toEqual([
      ['1', { result: 'below-floor', rank: null }],
      ['2', { result: 'above-floor', rank: 7 }]
    ]);
  });

  test('넣은 공고는 몇 곳이 넣었는지, 값이 없는 공고는 그 까닭을 말하고, 값이 있으면 말이 없다', () => {
    const listed = ['1', '2', '3', '4'].map((id) => openAuction(id, kst(14)));
    const notices = read({
      listed,
      entered: entered('1', [{ businessId: '1', ...value('90.0311') }]),
      states: new Map([
        ['2', 'floor-rate-excluded'],
        ['3', 'not-computed'],
        ['4', 'value']
      ])
    });
    expect(notices.map((notice) => noticeWord(notice, true)?.text ?? null)).toEqual([
      '넣음 1곳',
      '하한율 88%',
      '계산 전',
      null
    ]);
    expect(noticeWord(notices[0]!, false)?.text).toBe('넣음');
  });
});

describe('오늘 마감하지 않았는데 오늘 개찰하는 공고', () => {
  test('오늘 마감한 공고를 빼고 개찰이 이른 차례로 준다', () => {
    const rows = [
      waitingRow({ auctionId: '3', businessId: '1', openedAt: kst(15) }),
      waitingRow({ auctionId: '2', businessId: '1', openedAt: kst(10) }),
      openedRow({ auctionId: '1', businessId: '1', openedAt: kst(9) }),
      openedRow({ auctionId: '9', businessId: '1', openedAt: kst(9) })
    ];
    const closing = [closingRow(waitingRow({ auctionId: '9', businessId: '1', openedAt: kst(9) }))];
    expect(
      otherOpenings(rows, closing, NOW).map(({ auctionId, result }) => [
        auctionId,
        result?.result ?? null
      ])
    ).toEqual([
      ['1', 'above-floor'],
      ['2', 'roster-pending'],
      ['3', null]
    ]);
  });
});
