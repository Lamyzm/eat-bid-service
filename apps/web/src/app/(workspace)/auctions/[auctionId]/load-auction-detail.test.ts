import { describe, expect, test } from 'bun:test';

import type {
  BusinessAuctionLedgerRead,
  BusinessBidValueRead,
  MyBusinessesRead
} from '@/api/account/server';
import type { AuctionRosterRead } from '@/api/auctions/server';
import {
  ledgerResponse,
  ledgerRow,
  ledgerValue
} from '@/entities/auction-ledger/__fixtures__/ledger';
import { shownRate } from '@/entities/auction-ledger/utils/ledger-result';

import {
  detailAuction,
  detailRoster,
  itemCells,
  learnedValue,
  notObservedRoster
} from './__fixtures__/detail';
import type { RosterLine } from './_roster/utils/present-roster';
import { loadAuctionDetail } from './load-auction-detail';

const AFTER = '2026-12-05T00:00:00Z';
const BEFORE = '2026-12-03T00:00:00Z';

function listed(): MyBusinessesRead {
  return {
    kind: 'businesses',
    response: {
      businesses: [
        {
          businessId: '3',
          supplierLabel: '오뚜기축산',
          supplier: { kind: 'linked', supplierPartyId: '4200' }
        },
        { businessId: '9', supplierLabel: null, supplier: { kind: 'unobserved' } }
      ]
    }
  } as unknown as MyBusinessesRead;
}

function ledger(rows: ReturnType<typeof ledgerRow>[]): BusinessAuctionLedgerRead {
  return { kind: 'ledger', response: ledgerResponse(rows) };
}

function dependencies(input: {
  readonly now?: string;
  readonly rows?: ReturnType<typeof ledgerRow>[];
  readonly roster?: AuctionRosterRead | (() => Promise<AuctionRosterRead>);
  readonly bidValue?: BusinessBidValueRead;
  readonly asked?: unknown[];
  readonly area?: string | null;
  readonly cellsAsked?: unknown[];
}) {
  const rows = input.rows ?? [];
  return {
    parseId: (value: string) => {
      if (!/^[1-9]\d*$/u.test(value)) throw new Error('잘못된 id');
      return value;
    },
    now: input.now ?? AFTER,
    today: '2026-12-07',
    area: input.area ?? null,
    readAuction: async ({ auctionId }: { readonly auctionId: string }) =>
      auctionId === '404'
        ? ({ kind: 'not-found' } as const)
        : ({ kind: 'auction', response: detailAuction({ auctionId }) } as const),
    readBusinesses: async () => listed(),
    readOrganizationLedger: async (request: { readonly organizationId: string }) => {
      input.asked?.push(['organization', request.organizationId]);
      return ledger(rows);
    },
    readRoster: async () => {
      const roster = input.roster ?? { kind: 'roster', response: notObservedRoster() };
      return typeof roster === 'function' ? roster() : roster;
    },
    readBidValue: async (request: { readonly businessId: string; readonly bidNo: string }) => {
      input.asked?.push(['bid-value', request.businessId, request.bidNo]);
      return input.bidValue ?? learnedValue('89.2170', '892170.00');
    },
    readBusinessLedger: async (request: {
      readonly businessId: string;
      readonly fromMonth: string;
      readonly throughMonth: string;
    }) => {
      input.asked?.push(['ledger', request.businessId, request.fromMonth, request.throughMonth]);
      return ledger(rows);
    },
    readItemCells: async (request: { readonly auctionId: string; readonly area?: string }) => {
      input.cellsAsked?.push(request);
      return { kind: 'cells', response: itemCells({ areaId: request.area }) } as const;
    }
  };
}

describe('공고 상세 조립', () => {
  test('잘못된 id와 없는 공고는 404다', async () => {
    expect(await loadAuctionDetail('abc', dependencies({}))).toBeNull();
    expect(await loadAuctionDetail('404', dependencies({}))).toBeNull();
  });

  test('개찰 전에는 이어진 사업장마다 확장과 같은 값을 읽고 명단 판·자리 그림을 두지 않는다', async () => {
    const asked: unknown[] = [];
    const view = await loadAuctionDetail('1', dependencies({ now: BEFORE, asked }));
    expect(view?.phase).toBe('before-open');
    expect(view?.roster).toBeNull();
    expect(view?.values?.map((row) => [row.name, row.eatbid])).toEqual([
      ['오뚜기축산', { kind: 'value', rate: '89.217', won: '892,170원', state: null, note: null }]
    ]);
    expect(asked).toContainEqual(['bid-value', '3', 'E261204-000001-0']);
    expect(asked).toContainEqual(['ledger', '3', '2026-09', '2026-11']);
    expect(view?.place).toBeNull();
  });

  test('개찰 뒤 같은 공고면 위 칸·명단 줄·결과 화면 장부가 같은 낙찰 값·내 값·eatbid 값을 낸다', async () => {
    const row = ledgerRow({
      auctionId: '1',
      own: { value: ledgerValue('89.6000', '896000.00'), belowFloor: false, won: false },
      outcome: { state: 'awarded', winning: ledgerValue('89.4000', '894000.00') }
    });
    const roster = detailRoster(
      [
        { rate: '88.900' },
        { rate: '89.400', name: '대성미트' },
        { rate: '89.600', supplierPartyId: '4200', name: '오뚜기축산' }
      ],
      { award: 1 }
    );
    const view = await loadAuctionDetail(
      '1',
      dependencies({ rows: [row], roster: { kind: 'roster', response: roster } })
    );
    if (view === null || view.values === null) throw new Error('화면이 있어야 한다.');
    const winningCell = view.facts.cells.find((cell) => cell.key === 'winning');
    expect(winningCell?.value).toBe(`${shownRate('89.4000')}%`);
    const value = view.values[0];
    expect(value?.own).toMatchObject({ rate: shownRate('89.6000'), note: '낙찰과 차이 0.200%p' });
    expect(value?.eatbid).toMatchObject({ rate: shownRate('89.3000'), state: 'won' });
    if (view.roster?.kind !== 'table') throw new Error('명단 표가 있어야 한다.');
    const mine = view.roster.view.items.find(
      (item): item is RosterLine => item.kind === 'line' && item.mine
    );
    expect(mine).toMatchObject({ rate: '89.600', won: '896,000원', gap: '+0.200%p' });
    expect(view.score?.businesses.map((score) => score.name)).toEqual(['오뚜기축산']);
  });

  test('명단을 읽지 못하면 명단 판만 못 읽음이고 공고 사실은 그대로다', async () => {
    const view = await loadAuctionDetail(
      '1',
      dependencies({
        rows: [ledgerRow({ auctionId: '1' })],
        roster: async () => {
          throw new Error('끊김');
        }
      })
    );
    expect(view?.roster).toEqual({ kind: 'failed' });
    expect(view?.facts.cells[0]?.label).toBe('낙찰 업체');
  });

  test('개찰 뒤 명단이 아직 없으면 명단 대기를 한 번만 말한다', async () => {
    const view = await loadAuctionDetail('1', dependencies({}));
    expect(view?.phase).toBe('waiting');
    expect(view?.roster).toEqual({ kind: 'waiting' });
    expect(view?.facts.cells.map((cell) => cell.value)).toEqual(['명단 대기']);
  });

  test('주소에서 고른 참가제한지역으로 비슷한 공고를 읽고, 못 읽으면 그 판만 실패로 둔다', async () => {
    const cellsAsked: unknown[] = [];
    const view = await loadAuctionDetail('1', dependencies({ area: '15670', cellsAsked }));
    expect(cellsAsked).toEqual([{ auctionId: '1', area: '15670' }]);
    expect(view?.cells?.section.kind).toBe('cells');

    const failing = {
      ...dependencies({}),
      readItemCells: async () => {
        throw new Error('끊김');
      }
    };
    const failed = await loadAuctionDetail('1', failing);
    expect(failed?.cells).toEqual({ school: null, section: { kind: 'failed' } });
    expect(failed?.facts.cells.length).toBeGreaterThan(0);
  });
});
