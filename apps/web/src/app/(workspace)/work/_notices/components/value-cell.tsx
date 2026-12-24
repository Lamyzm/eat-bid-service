/** @module 책임: 표의 eatbid 추천 칸 하나 — 값과 금액, 사업장마다 다른 값의 폭, 가려진 값, 값이 없는 까닭 — 을 그린다. */
import { Icons } from '@/shared/ui/icons';
import { Skeleton } from '@/shared/ui/skeleton';

import type { NoticeValueRead } from '../hooks/use-notice-values';
import { presentValueCell, type ValueCell } from '../utils/present-values';
import { NO_PASS, NOT_YET } from '../utils/value-words';

export function NoticeValue({ read }: { readonly read: NoticeValueRead }) {
  switch (read.kind) {
    case 'loading':
      return <Skeleton className='ml-auto h-5 w-16' />;
    case 'failed':
      return <span className='text-ink-3'>모름</span>;
    case 'row':
      return <Value cell={presentValueCell(read.row)} />;
  }
}

function Value({ cell }: { readonly cell: ValueCell }) {
  switch (cell.kind) {
    case 'value':
      return (
        <>
          <b className='text-subhead font-bold text-eatbid'>{cell.percent}</b>
          <span data-slot='value-note'>
            {cell.amount}
            {cell.national ? <NationalMark /> : null}
          </span>
        </>
      );
    case 'range':
      return (
        <>
          <b className='text-subhead font-bold tracking-tight text-eatbid'>
            {cell.low.replace('%', '')}~{cell.high}
          </b>
          <span data-slot='value-note'>사업장마다 다른 값</span>
        </>
      );
    case 'absent':
      switch (cell.reason) {
        case 'no-pass':
          return (
            <span data-slot='value-locked'>
              {/* 실제 값이 아니라 고정된 자리값이다. 가린 글을 읽어 값을 짐작할 수 없다. */}
              <b aria-hidden>90.000%</b>
              <Icons.lock aria-hidden className='size-3.5' />
              <span className='sr-only'>{NO_PASS}</span>
            </span>
          );
        case 'not-computed':
          return <span className='text-ink-3'>{NOT_YET}</span>;
        case 'floor-rate-excluded':
        case 'not-offered':
          return <span className='text-ink-3'>–</span>;
      }
  }
}

export function NationalMark() {
  return <i data-slot='national-mark'>전국 값</i>;
}
