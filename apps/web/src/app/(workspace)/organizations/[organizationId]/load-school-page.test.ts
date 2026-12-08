import { describe, expect, test } from 'bun:test';

import type { MyBusinessesRead, BusinessAuctionLedgerRead } from '@/api/account/server';
import {
  ledgerResponse,
  ledgerRow,
  ledgerValue
} from '@/entities/auction-ledger/__fixtures__/ledger';

import { loadSchoolPage, type SchoolView } from './load-school-page';

function business(businessId: string, linked: boolean, supplierLabel: string | null) {
  return {
    businessId,
    supplierLabel,
    supplier: linked ? { kind: 'linked' } : { kind: 'unlinked' }
  };
}

function listed(...businesses: ReturnType<typeof business>[]): MyBusinessesRead {
  return { kind: 'businesses', response: { businesses } } as unknown as MyBusinessesRead;
}

function ledger(
  rows: ReturnType<typeof ledgerRow>[],
  linked: readonly string[] = ['3']
): BusinessAuctionLedgerRead {
  const response = ledgerResponse(rows);
  return {
    kind: 'ledger',
    response: {
      ...response,
      businesses: linked.map((businessId) => ({ businessId, linked: true }))
    }
  };
}

function ready(view: SchoolView) {
  if (view.kind !== 'ready') throw new Error(`학교 화면이어야 하는데 ${view.kind}이다.`);
  return view;
}

const twoFirms = () => listed(business('3', true, '오뚜기축산'), business('4', true, '신성유통'));

describe('학교 화면 조립', () => {
  test('숫자 기관 ID가 아니거나 장부가 없다고 하면 없는 학교다', async () => {
    let asked = 0;
    const base = {
      search: { firm: null },
      readBusinesses: async () => twoFirms(),
      readLedger: async () => {
        asked += 1;
        return { kind: 'not-found' } as const;
      }
    };
    expect(await loadSchoolPage({ ...base, organizationId: '진영대창초' })).toEqual({
      kind: 'not-found'
    });
    expect(await loadSchoolPage({ ...base, organizationId: '041' })).toEqual({
      kind: 'not-found'
    });
    expect(asked).toBe(0);
    expect(await loadSchoolPage({ ...base, organizationId: '41' })).toEqual({ kind: 'not-found' });
  });

  test('사업장이 없으면 사업장 없음, 장부가 이어졌다고 본 사업장이 없으면 연결 없음, 조회가 던지면 실패다', async () => {
    const base = { organizationId: '41', search: { firm: null } };
    expect(
      await loadSchoolPage({
        ...base,
        readBusinesses: async () => listed(),
        readLedger: async () => ledger([])
      })
    ).toEqual({ kind: 'no-business' });
    expect(
      await loadSchoolPage({
        ...base,
        readBusinesses: async () => twoFirms(),
        readLedger: async () => ledger([], [])
      })
    ).toEqual({ kind: 'unlinked' });
    expect(
      await loadSchoolPage({
        ...base,
        readBusinesses: async () => twoFirms(),
        readLedger: async () => {
          throw new Error('끊김');
        }
      })
    ).toEqual({ kind: 'failed' });
  });

  test('기관 장부는 주소의 기관 ID로 낙찰 업체 이름 칸을 붙여 한 번 읽는다', async () => {
    const asked: unknown[] = [];
    await loadSchoolPage({
      organizationId: '41',
      search: { firm: null },
      readBusinesses: async () => twoFirms(),
      readLedger: async (input) => {
        asked.push(input);
        return ledger([]);
      }
    });
    expect(asked).toEqual([{ organizationId: '41', include: 'winner' }]);
  });

  test('주소의 사업장을 고르고, 없는 사업장이면 첫 사업장을 고른다', async () => {
    const rows = [
      ledgerRow({ auctionId: '1', businessId: '3' }),
      ledgerRow({ auctionId: '1', businessId: '4', own: null })
    ];
    const load = (firm: string | null) =>
      loadSchoolPage({
        organizationId: '41',
        search: { firm },
        readBusinesses: async () => twoFirms(),
        readLedger: async () => ledger(rows, ['3', '4'])
      });
    const second = ready(await load('4'));
    expect(second.summary.own).toEqual({ name: '신성유통', submitted: 0, won: 0, below: 0 });
    expect(second.choices.map((choice) => [choice.href, choice.current])).toEqual([
      ['/organizations/41', false],
      ['/organizations/41?firm=4', true]
    ]);
    expect(ready(await load('999')).summary.own.name).toBe('오뚜기축산');
  });

  test('같은 공고의 사업장 줄 둘은 공고 하나로 세고, 장부에 없는 사업장 줄은 버린다', async () => {
    const rows = [
      ledgerRow({ auctionId: '1', businessId: '3', openedAt: '2026-11-03T02:00:00Z' }),
      ledgerRow({ auctionId: '1', businessId: '4', openedAt: '2026-11-03T02:00:00Z' }),
      ledgerRow({
        auctionId: '2',
        businessId: '3',
        openedAt: '2026-12-04T02:00:00Z',
        own: { value: ledgerValue('89.4000'), belowFloor: false, won: true }
      }),
      ledgerRow({ auctionId: '3', businessId: '9' })
    ];
    const view = ready(
      await loadSchoolPage({
        organizationId: '41',
        search: { firm: null },
        readBusinesses: async () => twoFirms(),
        readLedger: async () => ledger(rows, ['3', '4'])
      })
    );
    expect(view.name).toBe('칠산초등학교');
    expect(view.summary.noticeCount).toBe(2);
    expect(view.notices.map((line) => line.auctionId)).toEqual(['2', '1']);
    expect(view.notices[1]?.own.map((own) => own.name)).toEqual(['오뚜기축산', '신성유통']);
    expect(view.chart.notices.map((notice) => notice.id)).toEqual(['1', '2']);
    expect(view.summary.windowText).toBe('2026년 1월~12월');
  });
});
