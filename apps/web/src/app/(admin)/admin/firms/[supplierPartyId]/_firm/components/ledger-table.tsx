/**
 * @module 책임: 업체 한 곳 화면 왼쪽의 업체 장부 표 — 최근 개찰 공고 한 줄씩, 넣은 값과 낙찰 값은 기초금액 대비 % — 와 머리의 `성적 보기`
 * 링크를 그린다(admin-ia spec §1.4). 사장님 화면 부품은 들이지 않고 이 업체의 운영 성적 화면(`…/review`)으로 보낸다(README §5.4, #1176).
 */
import type { Temporal } from '@eatbid/domain';
import Link from 'next/link';

import type { OperatorFirmLedgerRead, OperatorFirmLedgerV1Response } from '@/api/operator';
import { buildFirmReviewRoute } from '@/routing/admin';
import { ReadFailure } from '@/shared/ui/empty-state';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { windowText } from '@/app/(admin)/admin/_shared-customers/utils/present-shared';
import {
  ledgerView,
  LEDGER_ROW_LIMIT,
  type LedgerLine,
  type LedgerView
} from '../utils/present-firm';

const HEAD = 'px-3 text-label font-medium text-ink-3';
const NUMBER_HEAD = `${HEAD} text-right`;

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
      className='grid content-start rounded-panel bg-panel'
    >
      <div className='flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-3.5 pt-4 pb-3'>
        <h2 id='firm-ledger-title' className='text-body font-bold'>
          최근 투찰 공고
          {view.kind === 'failed' ? null : <LedgerSummary response={view.response} />}
        </h2>
        <Link
          href={buildFirmReviewRoute(supplierPartyId)}
          className='text-label font-semibold text-brand-strong hover:underline'
        >
          성적 보기
        </Link>
      </div>
      <LedgerBody view={view} />
    </section>
  );
}

function LedgerSummary({ response }: { readonly response: OperatorFirmLedgerV1Response }) {
  return (
    <span className='ms-2 text-label font-normal text-ink-3 tabular-nums'>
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

function LedgerLines({ lines }: { readonly lines: readonly LedgerLine[] }) {
  return (
    <Table className='text-body'>
      <TableHeader>
        <TableRow className='hover:bg-transparent'>
          <TableHead scope='col' className={HEAD}>
            개찰일
          </TableHead>
          <TableHead scope='col' className={HEAD}>
            기관 · 공고
          </TableHead>
          <TableHead scope='col' className={NUMBER_HEAD}>
            넣은 값
          </TableHead>
          <TableHead scope='col' className={NUMBER_HEAD}>
            낙찰 값
          </TableHead>
          <TableHead scope='col' className={HEAD}>
            결과
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {lines.map((line) => (
          <TableRow key={line.key} className='border-line'>
            <TableCell className='px-3 whitespace-nowrap tabular-nums'>{line.opened}</TableCell>
            <TableCell className='px-3 whitespace-normal'>
              <span className='block'>{line.organization}</span>
              <span className='block text-label text-ink-3'>
                {line.title}
                {line.bidNo === null ? null : (
                  <span className='whitespace-nowrap tabular-nums'> · {line.bidNo}</span>
                )}
              </span>
            </TableCell>
            <TableCell className='px-3 text-right tabular-nums'>{line.own}</TableCell>
            <TableCell className='px-3 text-right tabular-nums'>{line.winning}</TableCell>
            <TableCell className='px-3 whitespace-nowrap'>{line.result}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
