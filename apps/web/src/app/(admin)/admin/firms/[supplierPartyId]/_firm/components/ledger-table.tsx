/**
 * @module 책임: 업체 한 곳 화면 왼쪽의 업체 장부 표 — 최근 개찰 공고 한 줄씩, 넣은 값과 낙찰 값은 기초금액 대비 % — 와 머리의 `이 업체 값 보기`,
 * `성적 보기` 링크를 그린다(admin-ia spec §1.4). 사장님 화면 부품은 들이지 않고 이 업체의 운영 성적 화면(`…/review`)으로 보낸다(README §5.4, #1176).
 */
import type { Temporal } from '@eatbid/domain';
import Link from 'next/link';

import type { OperatorFirmLedgerRead, OperatorFirmLedgerV1Response } from '@/api/operator';
import { buildFirmBrowseRoute, buildFirmReviewRoute } from '@/routing/admin';
import { ReadFailure } from '@/shared/ui/empty-state';

import { windowText } from '@/app/(admin)/admin/_shared-customers/utils/present-shared';
import { ledgerView, LEDGER_ROW_LIMIT, type LedgerView } from '../utils/present-firm';
import { LedgerLines } from './ledger-lines';

/** 글은 작게 두고 누르는 자리만 44px로 넓힌다. */
const TOUCH_LINK = 'relative after:absolute after:-inset-x-2 after:-inset-y-3 hover:underline';

interface LedgerTableProps {
  readonly supplierPartyId: string;
  /** 장부를 읽지 못했으면 null이다. 운영 판은 장부 없이도 선다. */
  readonly ledger: OperatorFirmLedgerRead | null;
  readonly today: Temporal.PlainDate;
}

export function LedgerTable({ supplierPartyId, ledger, today }: LedgerTableProps) {
  const view = ledgerView(ledger, today);
  return (
    <section
      aria-labelledby='firm-ledger-title'
      className='@container/ledger grid content-start rounded-panel bg-panel'
    >
      <div className='flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-3.5 pt-4 pb-3'>
        <h2
          id='firm-ledger-title'
          className='flex flex-wrap items-baseline gap-x-2 text-body font-bold'
        >
          최근 투찰 공고
          {view.kind === 'failed' ? null : <LedgerSummary response={view.response} />}
        </h2>
        <div className='flex gap-4 text-label font-semibold text-brand-strong'>
          <Link href={buildFirmBrowseRoute(supplierPartyId)} className={TOUCH_LINK}>
            이 업체 값 보기
          </Link>
          <Link href={buildFirmReviewRoute(supplierPartyId)} className={TOUCH_LINK}>
            성적 보기
          </Link>
        </div>
      </div>
      <LedgerBody view={view} />
    </section>
  );
}

function LedgerSummary({ response }: { readonly response: OperatorFirmLedgerV1Response }) {
  return (
    <span className='text-label font-normal text-ink-3 tabular-nums'>
      {windowText(response.window)} · {response.counts.rows}건
      {response.counts.rows > LEDGER_ROW_LIMIT ? ` 중 최근 ${LEDGER_ROW_LIMIT}건` : ''}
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
