import { describe, expect, test } from 'bun:test';

import type { BusinessAuctionLedgerRead, MyBusinessesRead } from '@/api/account/server';

import {
  ledgerResponse,
  ledgerRow,
  ledgerValue
} from '@/entities/auction-ledger/__fixtures__/ledger';
import { loadResultPage, type ResultView } from './load-result-page';

const empty = { unit: null, month: null, day: null, firm: null, state: null } as const;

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

function ledger(rows: ReturnType<typeof ledgerRow>[], businessId = '3'): BusinessAuctionLedgerRead {
  return { kind: 'ledger', response: ledgerResponse(rows, businessId) };
}

function ready(view: ResultView) {
  if (view.kind !== 'ready') throw new Error(`결과 화면이어야 하는데 ${view.kind}이다.`);
  return view;
}

describe('결과 화면 조립', () => {
  test('사업장이 없으면 사업장 없음, 이어진 사업장이 없으면 연결 없음, 조회가 던지면 실패다', async () => {
    const base = { search: empty, today: '2026-12-07', readLedger: async () => ledger([]) };
    expect(await loadResultPage({ ...base, readBusinesses: async () => listed() })).toEqual({
      kind: 'no-business'
    });
    expect(
      await loadResultPage({
        ...base,
        readBusinesses: async () => listed(business('3', false, null))
      })
    ).toEqual({ kind: 'unlinked' });
    expect(
      await loadResultPage({
        ...base,
        readBusinesses: async () => {
          throw new Error('끊김');
        }
      })
    ).toEqual({ kind: 'failed' });
  });

  test('사업장 목록이나 장부가 403이면 다시 시도가 아니라 권한 없음이다', async () => {
    const base = { search: empty, today: '2026-12-07' };
    expect(
      await loadResultPage({
        ...base,
        readBusinesses: async () => ({ kind: 'forbidden' }),
        readLedger: async () => ledger([])
      })
    ).toEqual({ kind: 'forbidden' });
    expect(
      await loadResultPage({
        ...base,
        readBusinesses: async () => listed(business('3', true, '오뚜기축산')),
        readLedger: async () => ({ kind: 'forbidden' })
      })
    ).toEqual({ kind: 'forbidden' });
  });

  test('장부는 오늘이 든 달까지 12달을 읽고 이어진 사업장만 읽는다', async () => {
    const asked: unknown[] = [];
    await loadResultPage({
      search: empty,
      today: '2026-12-07',
      readBusinesses: async () =>
        listed(business('3', true, '오뚜기축산'), business('4', false, null)),
      readLedger: async (input) => {
        asked.push(input);
        return ledger([]);
      }
    });
    expect(asked).toEqual([{ businessId: '3', fromMonth: '2026-01', throughMonth: '2026-12' }]);
  });

  test('하루 보기는 그날 개찰만 줄로 남기고 개찰 없는 날은 빈 줄과 0을 낸다', async () => {
    const rows = [
      ledgerRow({ auctionId: '1', openedAt: '2026-12-04T02:00:00Z' }),
      ledgerRow({ auctionId: '2', openedAt: '2026-12-05T02:00:00Z' })
    ];
    const deps = {
      today: '2026-12-07',
      readBusinesses: async () => listed(business('3', true, '오뚜기축산')),
      readLedger: async () => ledger(rows)
    };
    const day = ready(
      await loadResultPage({ ...deps, search: { ...empty, unit: 'day', day: '2026-12-04' } })
    );
    expect(day.notices.map((line) => line.auctionId)).toEqual(['1']);
    expect(day.summary.total).toBe(1);

    const quiet = ready(await loadResultPage({ ...deps, search: { ...empty, unit: 'day' } }));
    expect(quiet.notices).toEqual([]);
    expect(quiet.summary.total).toBe(0);
    expect(quiet.period.days?.find((cell) => cell.today)?.count).toBe(0);

    const month = ready(await loadResultPage({ ...deps, search: empty }));
    expect(month.notices.map((line) => line.auctionId)).toEqual(['2', '1']);
  });

  test('누른 칸이 있으면 공고 줄 수가 그 칸의 수와 같다', async () => {
    const rows = [
      ledgerRow({ auctionId: '1' }),
      ledgerRow({
        auctionId: '2',
        own: { value: ledgerValue('89.4000'), belowFloor: false, won: true }
      }),
      ledgerRow({
        auctionId: '3',
        own: { value: ledgerValue('88.9000'), belowFloor: true, won: false },
        eatbid: { state: 'none', reason: 'not-computed' }
      })
    ];
    const view = ready(
      await loadResultPage({
        search: { ...empty, firm: '3', state: 'below' },
        today: '2026-12-07',
        readBusinesses: async () => listed(business('3', true, '오뚜기축산')),
        readLedger: async () => ledger(rows)
      })
    );
    const chip = view.summary.businesses[0]!.own.find((own) => own.state === 'below')!;
    expect(view.notices).toHaveLength(chip.count);
    expect(view.notices[0]!.eatbid[0]).toEqual({ kind: 'none', reason: 'not-computed' });
  });
});
