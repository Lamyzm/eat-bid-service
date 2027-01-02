/**
 * @module 책임: 업체 한 곳 화면의 장부 표가 보일 줄만큼 장부를 어느 달 창으로 읽을지 정한다. 12달을 한 번에 읽으면 투찰이 많은 업체에서 몇 초가 걸려
 * 최근 석 달을 먼저 읽고, 표를 채우지 못할 때만 12달을 읽는다(#1735).
 */
import type { Temporal } from '@eatbid/domain';

import type { OperatorFirmLedgerRead } from '@/api/operator';

import { LEDGER_ROW_LIMIT } from './present-firm';

const SHORT_MONTHS = 3;
/** 한 번에 읽을 수 있는 가장 긴 창이다. */
const LONG_MONTHS = 12;

export interface LedgerWindow {
  readonly fromMonth: string;
  readonly throughMonth: string;
}

/** @param month 창의 끝이 되는 이번 달(KST)이다. */
export async function readRecentLedger(
  read: (window: LedgerWindow) => Promise<OperatorFirmLedgerRead>,
  month: Temporal.PlainYearMonth
): Promise<OperatorFirmLedgerRead> {
  const windowOf = (months: number): LedgerWindow => ({
    fromMonth: month.subtract({ months: months - 1 }).toString(),
    throughMonth: month.toString()
  });
  const recent = await read(windowOf(SHORT_MONTHS));
  if (recent.kind !== 'ledger' || recent.response.counts.rows >= LEDGER_ROW_LIMIT) return recent;
  return await read(windowOf(LONG_MONTHS));
}
