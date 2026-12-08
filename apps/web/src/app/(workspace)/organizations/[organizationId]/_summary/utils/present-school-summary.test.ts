import { describe, expect, test } from 'bun:test';

import { ledgerRow, ledgerValue } from '@/entities/auction-ledger/__fixtures__/ledger';

import { gatherAuctions } from '@/app/(workspace)/organizations/[organizationId]/_utils/school-auctions';
import { presentSchoolSummary } from './present-school-summary';

const firm = { businessId: '3', name: '오뚜기축산' };

describe('학교 머리 칸 세기', () => {
  test('평균 참여는 공고마다 들어온 업체 수의 평균을 반올림하고 합을 함께 낸다', () => {
    const auctions = gatherAuctions([
      { ...ledgerRow({ auctionId: '1' }), bidderCount: 30 },
      { ...ledgerRow({ auctionId: '2' }), bidderCount: 31 }
    ]);
    const view = presentSchoolSummary(auctions, firm, '2026년 1월~12월');
    expect(view.noticeCount).toBe(2);
    expect(view.participation).toEqual({ average: 31, total: 61 });
  });

  test('공고가 없으면 평균 참여가 없고 넣은 공고도 0건이다', () => {
    expect(presentSchoolSummary([], firm, '')).toEqual({
      noticeCount: 0,
      windowText: '',
      participation: null,
      own: { name: '오뚜기축산', submitted: 0, won: 0, below: 0 }
    });
  });

  test('내 값 칸은 고른 사업장이 넣은 공고만 분모로 삼아 낙찰·하한미달을 센다', () => {
    const auctions = gatherAuctions([
      ledgerRow({
        auctionId: '1',
        own: { value: ledgerValue('89.4000'), belowFloor: false, won: true }
      }),
      ledgerRow({
        auctionId: '2',
        own: { value: ledgerValue('88.9000'), belowFloor: true, won: false }
      }),
      ledgerRow({ auctionId: '3' }),
      ledgerRow({ auctionId: '4', own: null }),
      ledgerRow({ auctionId: '5', businessId: '4' })
    ]);
    expect(presentSchoolSummary(auctions, firm, '').own).toEqual({
      name: '오뚜기축산',
      submitted: 3,
      won: 1,
      below: 1
    });
  });
});
