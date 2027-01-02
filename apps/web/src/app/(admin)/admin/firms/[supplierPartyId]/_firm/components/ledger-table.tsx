/**
 * @module 책임: 업체 한 곳 화면 왼쪽의 업체 장부 표 — 최근 개찰 공고 한 줄씩, 넣은 값과 낙찰 값은 기초금액 대비 % — 를 읽은 결과에 따라 그린다
 * (admin-ia spec §1.4, #1176).
 */
import type { Temporal } from '@eatbid/domain';

import type { OperatorFirmLedgerRead, OperatorFirmLedgerV1Response } from '@/api/operator';
import { ReadFailure } from '@/shared/ui/empty-state';

import { windowText } from '@/app/(admin)/admin/_shared-customers/utils/present-shared';
import { ledgerView, LEDGER_ROW_LIMIT, type LedgerView } from '../utils/present-firm';
import { LedgerFrame } from './ledger-frame';
import { LedgerLines } from './ledger-lines';

interface LedgerTableProps {
  readonly supplierPartyId: string;
  /** 장부를 읽지 못했으면 null이다. 운영 판은 장부 없이도 선다. */
  readonly ledger: OperatorFirmLedgerRead | null;
  readonly today: Temporal.PlainDate;
}

export function LedgerTable({ supplierPartyId, ledger, today }: LedgerTableProps) {
  const view = ledgerView(ledger, today);
  return (
    <LedgerFrame
      supplierPartyId={supplierPartyId}
      summary={view.kind === 'failed' ? null : <LedgerSummary response={view.response} />}
    >
      <LedgerBody view={view} />
    </LedgerFrame>
  );
}

/** 표를 넘게 있으면 읽은 창이 업체마다 달라 창의 건수를 적지 않는다. */
function LedgerSummary({ response }: { readonly response: OperatorFirmLedgerV1Response }) {
  return (
    <span className='text-label font-normal text-ink-3 tabular-nums'>
      {response.counts.rows > LEDGER_ROW_LIMIT
        ? `최근 ${LEDGER_ROW_LIMIT}건`
        : `${windowText(response.window)} · ${response.counts.rows}건`}
    </span>
  );
}

function LedgerBody({ view }: { readonly view: LedgerView }) {
  switch (view.kind) {
    case 'failed':
      return <ReadFailure subject='업체 장부' />;
    case 'empty':
      return (
        <p className='border-t border-line px-3.5 py-4 text-body text-ink-3'>
          이 기간에 투찰한 공고가 없어요
        </p>
      );
    case 'lines':
      return <LedgerLines lines={view.lines} />;
  }
}
