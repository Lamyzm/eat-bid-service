/**
 * @module 책임: 펼친 시계의 오른쪽 자료 판 — 고른 시간대의 머리, 남은 시간, 정확한 개찰 시각마다 묶은 공고 — 를 그린다. 결과가 나온 공고는 결과 줄로, 기다리는
 * 공고는 내가 넣은 값으로 보인다.
 */
'use client';

import { formatCount } from '@/shared/lib/number-format';
import { TileSheet } from '@/shared/ui/expand-board/tile-full';

import { OpenedNoticeRow } from '@/app/(workspace)/home/_components/opened-notice-row';
import { ValueTrackLegend } from '@/app/(workspace)/home/_components/value-track';
import { useHomeBusinesses } from '@/app/(workspace)/home/_hooks/use-home-businesses';
import { waitingColumns, type HourNote, type HourSheet as Sheet } from '../utils/hour-sheet';
import { Countdown } from './countdown';
import { WaitingList } from './waiting-list';
import { WaitingTable } from './waiting-table';

export function HourSheet({ sheet, asOf }: { readonly sheet: Sheet; readonly asOf: string }) {
  const { businesses } = useHomeBusinesses();
  const columns = waitingColumns(
    sheet.groups.flatMap((group) => group.waiting),
    businesses.map((business) => business.businessId)
  );
  const hasOpened = sheet.groups.some((group) => group.opened.length > 0);
  return (
    <TileSheet
      title={sheet.title}
      description={
        <>
          <NoteText note={sheet.note} asOf={asOf} />
          {hasOpened ? <ValueTrackLegend /> : null}
        </>
      }
    >
      {sheet.groups.map(({ time, count, opened, waiting }) => (
        <section key={time} aria-label={`${time} 개찰`}>
          {sheet.groups.length === 1 ? null : (
            <h4 className='mx-2.5 mt-3.5 mb-1 text-control font-bold tabular-nums'>
              {time} <span className='font-medium text-ink-3'>{formatCount(count)}</span>
            </h4>
          )}
          {opened.length === 0 ? null : (
            <ul>
              {opened.map((notice) => (
                <OpenedNoticeRow key={notice.auctionId} notice={notice} />
              ))}
            </ul>
          )}
          {waiting.length === 0 ? null : columns === null ? (
            <WaitingList notices={waiting} />
          ) : (
            <WaitingTable notices={waiting} columns={columns} />
          )}
        </section>
      ))}
    </TileSheet>
  );
}

function NoteText({ note, asOf }: { readonly note: HourNote; readonly asOf: string }) {
  if (note.kind === 'text') return <p>{note.text}</p>;
  return (
    <p>
      <Countdown openedAt={note.openedAt} asOf={asOf} /> 뒤에 개찰해요
    </p>
  );
}
