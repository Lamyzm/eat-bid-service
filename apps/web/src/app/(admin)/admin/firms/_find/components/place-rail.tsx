/**
 * @module 책임: 지역·품목마다 업체 수를 많은 순으로 늘어놓고 하나를 고르게 한다. 고객이 있는 곳은 맨 아래에 접어 둔다. 넓은 화면의 왼쪽 칸과 좁은 화면의 서랍이
 * 같은 목록을 쓴다(#1676).
 */
'use client';

import { useState } from 'react';

import { EVERY_PLACE } from '@/app/(admin)/admin/firms/_utils/firm-list-search';
import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';

import { useRevealMore } from '../hooks/use-reveal-more';
import type { FindView, PlaceCount } from '../utils/find-view';

/** 처음 보이는 곳의 수다. 그 아래는 한두 곳뿐인 자리가 길게 이어진다. */
const FIRST_PLACES = 30;

interface PlaceRailProps {
  readonly view: FindView;
  readonly onPlace: (key: string) => void;
  /** 고객이 있는 곳을 읽지 못하면 접지 못하고 함께 보인다. 그 까닭과 다시 읽기를 맨 아래에 둔다. */
  readonly onRetryOccupied: (() => void) | null;
}

export function PlaceRail({ view, onPlace, onRetryOccupied }: PlaceRailProps) {
  const [more, setMore] = useState(false);
  const { list, reveal } = useRevealMore<HTMLUListElement>('[data-place]');
  const { free, occupied, place, searching, total } = view;
  const longest = Math.max(1, ...[...free, ...occupied].map(({ count }) => count));
  const pickedKey = searching ? null : (place?.key ?? EVERY_PLACE);
  const pickedOccupied = occupied.some(({ key }) => key === pickedKey);
  const [opened, setOpened] = useState(false);
  const open = opened || pickedOccupied;
  const shown = more ? free : free.slice(0, FIRST_PLACES);
  const line = (row: PlaceCount) => (
    <PlaceLine
      key={row.key}
      row={row}
      share={row.count / longest}
      picked={row.key === pickedKey}
      onPick={() => onPlace(row.key)}
    />
  );
  return (
    <div className='grid gap-1'>
      <ul ref={list}>
        <li className='mb-1 border-b border-line pb-1'>
          <Button
            variant='ghost'
            aria-current={pickedKey === EVERY_PLACE ? 'true' : undefined}
            onClick={() => onPlace(EVERY_PLACE)}
            className={cn(LINE, 'flex justify-between gap-3')}
          >
            <span>
              <span className='block font-bold'>전체</span>
              <span className='block text-label font-normal text-ink-2'>
                겹친 업체는 한 번만 셌어요
              </span>
            </span>
            <span className='font-bold tabular-nums'>{formatCount(total, '곳')}</span>
          </Button>
        </li>
        {shown.map(line)}
      </ul>
      {free.length > shown.length ? (
        <Button variant='ghost' size='sm' onClick={() => reveal(shown.length, () => setMore(true))}>
          {formatCount(free.length - shown.length, '개')} 더 보기
        </Button>
      ) : null}
      {occupied.length === 0 ? null : (
        <>
          <Button
            variant='ghost'
            size='sm'
            aria-expanded={open}
            // 고른 곳이 그 안에 있으면 접지 않는다. 무엇을 골랐는지 보이지 않게 된다.
            disabled={pickedOccupied}
            onClick={() => setOpened(!opened)}
          >
            고객이 있는 지역·품목 {formatCount(occupied.length, '개')}
            {open ? <Icons.chevronUp aria-hidden /> : <Icons.chevronDown aria-hidden />}
          </Button>
          {open ? <ul>{occupied.map(line)}</ul> : null}
        </>
      )}
      {onRetryOccupied === null ? null : (
        <p
          className='flex flex-wrap items-center gap-x-2 px-2.5 text-label text-ink-2'
          role='status'
        >
          고객이 있는 지역·품목을 불러오지 못해 따로 나누지 못했어요
          <Button variant='link' size='chip' onClick={onRetryOccupied}>
            다시 읽기
          </Button>
        </p>
      )}
    </div>
  );
}

const LINE =
  'h-auto min-h-11 w-full items-center rounded-nav px-2.5 py-1 text-start text-control font-semibold text-ink-1 aria-[current=true]:bg-brand-weak-2 aria-[current=true]:text-brand-strong';

function PlaceLine({
  row,
  share,
  picked,
  onPick
}: {
  readonly row: PlaceCount;
  readonly share: number;
  readonly picked: boolean;
  readonly onPick: () => void;
}) {
  return (
    <li>
      <Button
        variant='ghost'
        data-place={row.key}
        aria-current={picked ? 'true' : undefined}
        onClick={onPick}
        className={cn(LINE, 'grid grid-cols-[minmax(0,1fr)_2.75rem_3rem] gap-1.5')}
      >
        <span className='min-w-0'>
          <span className='block truncate' title={row.name}>
            {row.name}
          </span>
          {row.customers === null ? null : (
            <span
              className='block truncate text-label font-normal text-ink-2'
              title={row.customers}
            >
              고객 {row.customers}
            </span>
          )}
        </span>
        <span aria-hidden className='h-2'>
          <span
            className='block h-full min-w-0.75 rounded-badge bg-brand'
            style={{ width: `${(share * 100).toFixed(2)}%` }}
          />
        </span>
        <span className='text-end font-bold tabular-nums'>{formatCount(row.count, '곳')}</span>
      </Button>
    </li>
  );
}
