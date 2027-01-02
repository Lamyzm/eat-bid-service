import { describe, expect, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';

import type { OperatorFirmLedgerRead } from '@/api/operator';

import { readRecentLedger, type LedgerWindow } from './recent-ledger';

const month = Temporal.PlainYearMonth.from('2027-01');

const ledgerWith = (rows: number) =>
  ({ kind: 'ledger', response: { counts: { rows } } }) as unknown as OperatorFirmLedgerRead;

async function asked(first: OperatorFirmLedgerRead) {
  const windows: LedgerWindow[] = [];
  const read = await readRecentLedger(async (window) => {
    windows.push(window);
    return windows.length === 1 ? first : ledgerWith(99);
  }, month);
  return { windows, read };
}

describe('업체 장부를 읽는 창', () => {
  test('최근 석 달로 표가 차면 12달을 읽지 않는다', async () => {
    const first = ledgerWith(30);
    const { windows, read } = await asked(first);
    expect(windows).toEqual([{ fromMonth: '2026-11', throughMonth: '2027-01' }]);
    expect(read).toBe(first);
  });

  test('석 달 줄이 표를 채우지 못하면 12달을 읽어 그 답을 쓴다', async () => {
    const { windows, read } = await asked(ledgerWith(29));
    expect(windows[1]).toEqual({ fromMonth: '2026-02', throughMonth: '2027-01' });
    expect(read).toEqual(ledgerWith(99));
  });

  test('권한이 없거나 없는 업체라는 답은 다시 묻지 않는다', async () => {
    for (const kind of ['forbidden', 'not-found'] as const) {
      expect((await asked({ kind })).windows).toHaveLength(1);
    }
  });
});
