/** @module 책임: 이 업체와 전에 통화하거나 연락한 날, 결과, 메모를 늦은 것부터 보인다. 같은 말을 다시 묻지 않게 통화하면서 읽는 칸이다(#1693). */
'use client';

import { useId } from 'react';

import type { OperatorCallSheetV1Response } from '@/api/operator-calls';
import { useNotes } from '@/app/(admin)/admin/_notes/hooks/use-notes';
import { ReadFailure } from '@/shared/ui/empty-state';
import { Skeleton } from '@/shared/ui/skeleton';

import { pastContacts, type PastContact } from '../utils/past-contacts';

interface PastContactsPanelProps {
  readonly sheet: OperatorCallSheetV1Response;
  /** 지금 하는 통화다. 지난 연락에서 뺀다. */
  readonly callId: string;
}

export function PastContactsPanel({ sheet, callId }: PastContactsPanelProps) {
  const id = useId();
  const notes = useNotes({ kind: 'firm', supplierPartyId: sheet.firm.supplierPartyId });
  return (
    <section
      aria-labelledby={`${id}-title`}
      className='flex min-h-40 flex-col rounded-panel bg-panel px-4.5 py-4 shadow-panel lg:min-h-0 lg:flex-1'
    >
      <h2 id={`${id}-title`} className='text-subhead font-bold'>
        지난 연락
      </h2>
      <div className='mt-2 min-h-0 flex-1 lg:overflow-y-auto'>
        {notes.kind === 'reading' ? (
          <Skeleton className='h-16 w-full' />
        ) : notes.kind === 'failed' ? (
          <ReadFailure subject='지난 연락' onRetry={notes.retry} />
        ) : (
          <Contacts contacts={pastContacts(sheet, notes.board.items, callId)} />
        )}
      </div>
    </section>
  );
}

function Contacts({ contacts }: { readonly contacts: readonly PastContact[] }) {
  if (contacts.length === 0) {
    return <p className='text-control text-ink-2'>지난 연락이 없어요</p>;
  }
  return (
    <ul className='divide-y divide-line'>
      {contacts.map(({ key, day, what, who, difficulties, memo }) => (
        <li key={key} className='grid gap-0.5 py-2.5 first:pt-0'>
          <p className='flex flex-wrap items-baseline gap-x-3'>
            <span className='text-control text-ink-2 tabular-nums'>{day}</span>
            <span className='text-body font-bold'>{what}</span>
            <span className='ms-auto text-label text-ink-2'>{who}</span>
          </p>
          {difficulties === null ? null : (
            <p className='text-control text-ink-2'>어려워하는 점 · {difficulties}</p>
          )}
          {memo === null ? null : (
            <p className='text-control break-keep wrap-anywhere whitespace-pre-line'>{memo}</p>
          )}
        </li>
      ))}
    </ul>
  );
}
