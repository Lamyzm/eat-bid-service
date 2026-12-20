import { describe, expect, mock, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';
import { render } from '@testing-library/react';

import type {
  OperatorFirmLedgerRead,
  OperatorFirmLedgerRowWire,
  OperatorFirmLedgerV1Response
} from '@/api/operator';
import { ledgerRow } from '@/entities/auction-ledger/__fixtures__/ledger';

/** 읽기 실패의 다시 받기는 Next 라우터 몫이다. 여기서는 표가 어느 갈래를 그리는지만 본다. */
const real = await import('next/navigation');
mock.module('next/navigation', () => ({
  ...real,
  useRouter: () => ({ refresh: () => undefined })
}));

const { LedgerTable } = await import('./ledger-table');

const today = Temporal.PlainDate.from('2026-12-11');

function firmRow(auctionId: string): OperatorFirmLedgerRowWire {
  const { businessId: _businessId, eatbid: _eatbid, ...rest } = ledgerRow({ auctionId });
  return {
    ...rest,
    eatbid: { state: 'none', reason: 'not-computed' }
  } as OperatorFirmLedgerRowWire;
}

function ledgerOf(
  rows: readonly OperatorFirmLedgerRowWire[],
  total = rows.length
): OperatorFirmLedgerRead {
  return {
    kind: 'ledger',
    response: {
      window: { fromMonth: '2026-01', throughMonth: '2026-12' },
      counts: { rows: total },
      rows
    } as unknown as OperatorFirmLedgerV1Response
  };
}

function show(ledger: OperatorFirmLedgerRead | null) {
  return render(<LedgerTable supplierPartyId='7' ledger={ledger} today={today} />);
}

describe('업체 장부 표', () => {
  test('장부를 읽지 못했거나 권한·업체가 없다는 답이면 머리 건수 없이 읽기 실패를 그린다', () => {
    for (const ledger of [null, { kind: 'forbidden' }, { kind: 'not-found' }] as const) {
      const screen = show(ledger);
      expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('최근 투찰 공고');
      expect(screen.getByRole('alert')).toBeTruthy();
      expect(screen.queryByRole('table')).toBeNull();
      // 성적 보기는 이 업체의 운영 성적 화면으로 간다. 옛 성적 화면의 `?firm=`으로 가지 않는다.
      expect(screen.getByRole('link', { name: '성적 보기' }).getAttribute('href')).toBe(
        '/admin/firms/7/review'
      );
      screen.unmount();
    }
  });

  test('이 기간에 넣은 공고가 없으면 표 대신 그 사실을 쓰고 머리에 0건을 단다', () => {
    const screen = show(ledgerOf([]));
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(
      '최근 투찰 공고2026-01~2026-12 · 0건'
    );
    expect(screen.getByText('이 기간에 투찰한 공고가 없어요')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('넣은 공고가 있으면 한 줄씩 표로 그리고, 상한을 넘으면 머리에 최근 몇 건인지 단다', () => {
    const screen = show(ledgerOf([firmRow('1'), firmRow('2')], 45));
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(
      '최근 투찰 공고2026-01~2026-12 · 45건 중 최근 30건'
    );
    expect(screen.getAllByRole('row')).toHaveLength(3);
    expect(screen.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
      '개찰일',
      '기관 · 공고',
      '넣은 값',
      '낙찰 값',
      '결과'
    ]);
  });
});
