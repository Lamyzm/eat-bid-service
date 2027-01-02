import { describe, expect, test } from 'bun:test';

import type { MyOrganizationBidsV1Response } from '@/api/account';
import type { OrganizationRoundHistoryRead } from '@/api/organizations';

import { cutNote, NO_HISTORY, ownHistoryIn, wholeCount, wholeHistoryIn } from './whole-history';

type Ready = Extract<OrganizationRoundHistoryRead, { kind: 'history' }>['response'];
const percent = (value: string) => ({ value, unit: 'percentage-points' }) as const;
const round = (
  auctionId: string,
  openedAt: string,
  winning: string | null,
  floor: string | null = '88.0000'
): Ready['rounds'][number] => ({
  auctionId,
  openedAt,
  winning: winning === null ? null : percent(winning),
  floor: floor === null ? null : percent(floor)
});
/** 서버는 늦게 개찰한 공고부터 준다. */
const read = (rounds: Ready['rounds'], sampleCount = rounds.length) =>
  wholeHistoryIn({
    kind: 'history',
    response: { rounds, meta: { sampleCount } }
  } as OrganizationRoundHistoryRead);

describe('학교의 처음 공고부터의 기록', () => {
  test('오래된 공고부터 세우고, 공고가 없던 해도 빠뜨리지 않는다', () => {
    const { rounds, years } = read([
      round('3', '2026-07-01T02:00:00Z', '89.1000'),
      round('2', '2024-01-01T02:00:00Z', '88.9000'),
      round('1', '2023-12-31T02:00:00Z', '88.7000')
    ]);
    expect(rounds.map(({ auctionId }) => auctionId)).toEqual(['1', '2', '3']);
    expect(years).toEqual(['2023', '2024', '2025', '2026']);
    expect(rounds.map(({ spot }) => Math.floor(spot))).toEqual([0, 1, 3]);
    expect(rounds[2]?.spot).toBe(3.5);
  });

  test('해는 한국 날짜로 나눈다', () => {
    const { years } = read([round('1', '2024-12-31T16:00:00Z', '89.1000')]);
    expect(years).toEqual(['2025']);
  });

  test('낙찰이 나오지 않은 공고는 세우지 않고, 모르는 하한은 0이 아니라 빈 값이다', () => {
    const { rounds } = read([
      round('2', '2025-03-02T02:00:00Z', null),
      round('1', '2025-03-01T02:00:00Z', '89.1000', null)
    ]);
    expect(rounds).toHaveLength(1);
    expect(rounds[0]?.floor).toBeNull();
  });

  test('낙찰이 하나도 없거나 학교를 찾지 못하면 빈 기록이다', () => {
    expect(read([round('1', '2025-03-01T02:00:00Z', null)])).toEqual(NO_HISTORY);
    expect(wholeHistoryIn({ kind: 'not-found' } as OrganizationRoundHistoryRead)).toEqual(
      NO_HISTORY
    );
  });

  test('오래된 공고가 빠졌으면 모두라고 적지 않고 전체 수를 함께 말한다', () => {
    const rounds = [
      round('2', '2025-03-02T02:00:00Z', null),
      round('1', '2025-03-01T02:00:00Z', '89.1000')
    ];
    expect(wholeCount(read(rounds))).toBe('모두 1건');
    expect(cutNote(read(rounds))).toBeNull();
    expect(wholeCount(read(rounds, 3210))).toBe('최근 1건');
    expect(cutNote(read(rounds, 3210))).toBe('공고 3,210건 가운데 최근 2건만 담았어요');
  });
});

describe('내 사업장이 그 학교에 넣은 기록', () => {
  const response = {
    businesses: [
      {
        businessId: '301',
        linked: true,
        bids: [
          { auctionId: '1', rate: percent('88.6390') },
          { auctionId: '2', rate: null }
        ],
        sampleCount: 2
      },
      { businessId: '302', linked: false, bids: [], sampleCount: 0 }
    ]
  } as unknown as MyOrganizationBidsV1Response;

  test('넣었지만 값을 모르는 공고는 빈 값으로 남긴다', () => {
    const [first] = ownHistoryIn(response);
    expect(first?.rates.get('1')?.text).toBe('88.6390');
    expect(first?.rates.has('2')).toBe(true);
    expect(first?.rates.get('2')).toBeNull();
  });

  test('원본 업체로 이어지지 않은 사업장은 넣지 않은 것으로 적지 않게 뺀다', () => {
    expect(ownHistoryIn(response).map(({ businessId }) => businessId)).toEqual(['301']);
  });
});
