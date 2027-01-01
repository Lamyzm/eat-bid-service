/**
 * @module 책임: 펼친 지난 낙찰의 오른쪽 명단이다. 고른 공고의 업체를 등수대로 세우고, 누르면 그 업체의 줄이 그림에서 켜진다. 이름을 적으면 보이는 공고에 한 번이라도
 * 넣은 업체에서 찾는다.
 */
'use client';

import { memo, useState } from 'react';

import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { ReadFailure } from '@/shared/ui/empty-state';
import { TileSheet } from '@/shared/ui/expand-board/tile-full';
import { Icons } from '@/shared/ui/icons';
import { Input } from '@/shared/ui/input';
import { Skeleton } from '@/shared/ui/skeleton';

import { FirmGo } from '@/app/(workspace)/auctions/[auctionId]/_components/firm-go';
import { rateDigits } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import type { FoundFirm } from '@/app/(workspace)/auctions/[auctionId]/_utils/round-book';
import type { NamePick } from '../utils/line-pick';
import type { NameRow, NamesState } from '../utils/round-names';

/** 찾은 업체를 이만큼까지만 세운다. 더 적으면 좁혀진다. */
const FOUND_MAX = 40;

const INK: Record<NameRow['kind'], string> = {
  won: 'text-plot-won-ink',
  own: 'text-brand-strong',
  firm: 'text-ink-1',
  eatbid: 'text-plot-k2-ink',
  national: 'text-ink-2'
};

export const PastNames = memo(function PastNames({
  round,
  nowDay,
  rows,
  firms,
  own,
  pick,
  state
}: {
  readonly round: Round | undefined;
  /** `이번` 열을 골랐을 때의 개찰일이다. 아직 명단이 없다. */
  readonly nowDay: string | null;
  readonly rows: readonly NameRow[];
  readonly firms: readonly FoundFirm[];
  readonly own: ReadonlySet<string>;
  readonly pick: NamePick;
  readonly state: NamesState;
}) {
  const [text, setText] = useState('');
  const key = text.trim();
  const found = key === '' ? [] : firms.filter(({ name }) => name.includes(key));
  return (
    <TileSheet
      title={
        key !== ''
          ? '찾은 업체'
          : nowDay !== null
            ? `${nowDay} 명단`
            : round === undefined
              ? '명단'
              : `${round.monthDay} 명단 ${formatCount(round.bidderCount, '곳')}`
      }
      description={round === undefined || nowDay !== null ? undefined : '누르면 차트에 찍혀요'}
    >
      <div hidden={firms.length === 0} className='sticky top-0 z-2 bg-panel px-0.5 pt-0.5 pb-2'>
        <Input
          type='search'
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            // 첫 Esc는 적은 이름만 지운다. 판은 이미 다룬 Esc를 닫기로 받지 않는다.
            if (event.key !== 'Escape' || event.nativeEvent.isComposing || text === '') return;
            event.preventDefault();
            setText('');
          }}
          placeholder='다른 업체 찾기'
          aria-label='업체 찾기'
          autoComplete='off'
          className='h-10 rounded-nav border-transparent bg-press px-3 text-control'
        />
      </div>
      {state === 'waiting' ? (
        <Skeleton className='h-80 w-full' />
      ) : state === 'failed' ? (
        <ReadFailure subject='명단' />
      ) : key !== '' ? (
        found.length === 0 ? (
          <p className='px-2 py-6 text-center text-label text-ink-3'>
            보고 있는 공고에 넣은 적이 없는 업체예요.
          </p>
        ) : (
          <ul>
            {found.slice(0, FOUND_MAX).map(({ party, name, bids }) => (
              <NameLine
                key={party}
                place=''
                name={name}
                value={`${formatCount(bids)} 참여`}
                ink={own.has(party) ? INK.own : INK.firm}
                party={party}
                swatch={pick.swatchOf({ party, line: null })}
                onFlip={() => pick.flip({ party, line: null, name })}
              />
            ))}
          </ul>
        )
      ) : nowDay !== null ? (
        <p className='px-2 py-6 text-center text-label text-ink-3'>
          명단이 나오면 업체마다 넣은 값이 여기에 나와요.
        </p>
      ) : (
        <ul>
          {rows.map((row) => (
            <NameLine
              key={row.key}
              place={row.place}
              won={row.kind === 'won'}
              name={row.name}
              value={rateDigits(row.rate)}
              ink={INK[row.kind]}
              party={row.party}
              swatch={pick.swatchOf(row)}
              onFlip={() => pick.flip(row)}
            />
          ))}
        </ul>
      )}
    </TileSheet>
  );
});

function NameLine({
  place,
  won = false,
  name,
  value,
  ink,
  party,
  swatch,
  onFlip
}: {
  readonly place: string;
  readonly won?: boolean;
  readonly name: string;
  readonly value: string;
  readonly ink: string;
  readonly party: string | null;
  readonly swatch: string | null;
  readonly onFlip: () => void;
}) {
  const on = swatch !== null;
  return (
    <li className='flex items-center'>
      <Button
        variant='ghost'
        interaction='quiet'
        aria-pressed={on}
        onClick={onFlip}
        className={cn(
          'h-9 min-w-0 flex-1 justify-start gap-0.75 rounded-row pr-0.5 pl-0.5 text-label max-md:h-11',
          on && 'bg-press'
        )}
      >
        <span
          aria-hidden
          className={cn(
            'grid size-4.5 shrink-0 place-items-center rounded-full',
            on ? swatch : 'text-ink-3 inset-ring-[1.5px] inset-ring-line'
          )}
        >
          {on ? null : <Icons.add className='size-3' />}
        </span>
        <span
          className={cn(
            'w-6 shrink-0 text-left text-table font-semibold tracking-tight tabular-nums',
            won ? ink : 'text-ink-3'
          )}
        >
          {place}
        </span>
        <span className={cn('min-w-0 flex-1 truncate text-left font-semibold', ink)}>{name}</span>
        <span className={cn('shrink-0 font-bold tabular-nums', ink)}>{value}</span>
      </Button>
      <span className='grid w-5 shrink-0 place-items-center'>
        <FirmGo party={party} name={name} />
      </span>
    </li>
  );
}
