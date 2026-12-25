/** @module 책임: 표의 eatbid 추천 칸 하나 — 값과 금액, 사업장마다 다른 값의 폭, 값이 아직 없는 사업장 수, 공고를 여는 링크, 가려진 값, 값이 없는 까닭 — 을 그린다. */
import type { ReactNode } from 'react';

import { Icons } from '@/shared/ui/icons';
import { Skeleton } from '@/shared/ui/skeleton';

import type { NoticeValueRead } from '../hooks/use-notice-values';
import { presentValueCell, type ValueCell } from '../utils/present-values';
import { NO_PASS, NOT_OFFERED, NOT_YET, restText } from '../utils/value-words';

export function NoticeValue({
  read,
  marked,
  open
}: {
  readonly read: NoticeValueRead;
  /** `전국 값` 이름표를 이 줄에 단다. 목록 전체가 전국 값이면 열 머리가 대신 말한다. */
  readonly marked: boolean;
  /** 열면 값이 나오는 공고에 세울 링크다. */
  readonly open: ReactNode;
}) {
  switch (read.kind) {
    case 'loading':
      return <Skeleton className='ml-auto h-5 w-16' />;
    case 'gone':
      return <span className='text-ink-3'>마감·취소</span>;
    case 'failed':
      return <span className='text-ink-3'>모름</span>;
    case 'row':
      return <Value cell={presentValueCell(read.row)} marked={marked} open={open} />;
  }
}

function Value({
  cell,
  marked,
  open
}: {
  readonly cell: ValueCell;
  readonly marked: boolean;
  readonly open: ReactNode;
}) {
  switch (cell.kind) {
    case 'value':
      return (
        <>
          <b className='text-subhead font-bold text-eatbid'>{cell.percent}</b>
          <span data-slot='value-note'>
            {cell.rest === null ? cell.amount : restText(cell.rest)}
            {cell.national && marked ? <NationalMark /> : null}
          </span>
        </>
      );
    case 'range':
      return (
        <>
          <b className='text-subhead font-bold tracking-tight text-eatbid'>
            {cell.low.replace('%', '')}~{cell.high}
          </b>
          {cell.rest === null ? null : <span data-slot='value-note'>{restText(cell.rest)}</span>}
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
        case 'not-opened':
          return open;
        case 'not-computed':
          return <span className='text-ink-3'>{NOT_YET}</span>;
        case 'not-offered':
          return <span className='text-ink-3'>{NOT_OFFERED}</span>;
        case 'floor-rate-excluded':
          return <span className='text-ink-3'>–</span>;
      }
  }
}

export function NationalMark() {
  return <i data-slot='national-mark'>전국 값</i>;
}
