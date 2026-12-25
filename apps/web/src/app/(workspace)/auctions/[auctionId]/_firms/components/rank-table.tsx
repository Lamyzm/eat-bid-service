/** @module 책임: 업체마다 최근 공고에서 몇 등이었는지를 색 칸의 표로 그린다. 줄을 누르면 왼쪽에 그 업체의 기록이 선다. */
import { memo } from 'react';

import { cn } from '@/shared/lib/cn';
import { formatCount, groupDigits } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { SheetTable } from '@/app/(workspace)/auctions/[auctionId]/_components/sheet-table';
import type { FirmColumn, FirmPlace, FirmRow } from '../utils/firm-rows';
import { placeText } from '../utils/place-text';

const HEAD = 'px-1 text-center';

export const RankTable = memo(function RankTable({
  columns,
  rows,
  notices,
  picked,
  onPick
}: {
  readonly columns: readonly FirmColumn[];
  readonly rows: readonly FirmRow[];
  readonly notices: number;
  readonly picked: string;
  readonly onPick: (party: string) => void;
}) {
  return (
    <SheetTable label='업체마다 최근 공고의 등수'>
      <TableHeader>
        <TableRow>
          <TableHead scope='col' className='left-0 z-1 bg-panel pl-2.5 text-left'>
            업체
          </TableHead>
          {columns.map(({ auctionId, month, day, item }) => (
            <TableHead key={auctionId} scope='col' className={HEAD}>
              <span aria-hidden>{month}</span>
              <span className='sr-only'>{day}</span>
              {item === null ? null : <small className='block text-table'>{item}</small>}
            </TableHead>
          ))}
          <TableHead scope='col' className={HEAD}>
            낙찰
            {notices > columns.length ? (
              <small className='block text-table'>{formatCount(notices)} 중</small>
            ) : null}
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <FirmLine
            key={row.party}
            row={row}
            columns={columns}
            on={row.party === picked}
            onPick={onPick}
          />
        ))}
      </TableBody>
    </SheetTable>
  );
});

/** 줄 하나에 열두 칸이라, 업체를 고르면 켜지는 줄과 꺼지는 줄만 다시 그린다. */
const FirmLine = memo(function FirmLine({
  row: { party, name, mine, wins, places },
  columns,
  on,
  onPick
}: {
  readonly row: FirmRow;
  readonly columns: readonly FirmColumn[];
  readonly on: boolean;
  readonly onPick: (party: string) => void;
}) {
  return (
    <TableRow className='cursor-pointer' onClick={() => onPick(party)}>
      {/* 자판은 이름 단추로 고르고, 단추의 누름도 줄이 받는다. */}
      <TableHead
        scope='row'
        className='sticky left-0 z-1 w-37.5 max-w-37.5 min-w-37.5 border-0 bg-panel p-0.5 text-left max-sm:w-26 max-sm:max-w-26 max-sm:min-w-26'
      >
        <Button
          variant='ghost'
          interaction='quiet'
          aria-pressed={on}
          className={cn(
            'h-8.5 w-full justify-start rounded-row px-2 text-control font-semibold max-sm:px-1.5 max-sm:text-table',
            mine ? 'font-bold text-plot-mine-ink' : 'text-ink-1',
            on && 'bg-plot-firm text-panel hover:bg-plot-firm hover:text-panel'
          )}
        >
          <span className='truncate'>{name}</span>
        </Button>
      </TableHead>
      {places.map((place, index) => (
        <TableCell key={columns[index]?.auctionId} className='border-0 p-0.5'>
          <PlaceCell place={place} />
        </TableCell>
      ))}
      <TableCell className='border-0 p-0.5 text-center text-control font-bold'>
        {wins === 0 ? '–' : groupDigits(wins)}
      </TableCell>
    </TableRow>
  );
});

function paintOf({ place, won }: { readonly place: number; readonly won: boolean }): string {
  if (won) return 'bg-plot-won font-extrabold text-plot-on-won';
  if (place <= 5) return 'bg-plot-won-weak text-ink-1';
  if (place <= 15) return 'bg-plot-won-faint text-ink-1';
  return 'bg-press text-ink-2';
}

function PlaceCell({ place }: { readonly place: FirmPlace }) {
  if (place.kind === 'absent') return <span className='sr-only'>{placeText(place)}</span>;
  return (
    <span
      className={cn(
        'grid h-8.5 min-w-9 place-items-center rounded-row font-bold',
        place.kind === 'place' ? paintOf(place) : 'text-table font-medium text-ink-2'
      )}
    >
      {place.kind === 'place' ? (
        <span>
          {place.place}
          <span className='sr-only'>등</span>
        </span>
      ) : place.kind === 'low' ? (
        '미달'
      ) : (
        '–'
      )}
    </span>
  );
}
