/**
 * @module 책임: 결과 `내 지역 다른 공고` 한 줄 표 — 열 머리(개찰·학교·참가제한지역·낙찰 업체·참여·낙찰 값)와 개찰일 묶음 줄 — 을 그린다(시안 R3
 * `otherTable`). 넓은 창의 줄기 나눔은 `live-list`가 맡는다 — 이 목록은 즉시 반영이 없어 새 줄 강조·붙들기를 쓰지 않는다.
 */
'use client';

import Link from 'next/link';
import type { CSSProperties } from 'react';

import { LiveList, streamCountOf } from '@/capabilities/live-intake';
import { cn } from '@/shared/lib/cn';
import { buildAuctionRoute } from '@/routing/auction';

import type { AwardGroupView, AwardRowView } from '../utils/present-awards';
import './awards-list.css';

const MAX_STREAMS = 6;
const COLUMNS = [
  { label: '개찰', right: false },
  { label: '학교', right: false },
  { label: '참가제한지역', right: false },
  { label: '낙찰 업체', right: false },
  { label: '참여', right: true },
  { label: '낙찰 값', right: true }
] as const;

function ColumnHead({ copy }: { readonly copy: number }) {
  // 둘째 줄기부터의 열 머리는 눈으로 줄기를 읽게 돕는 사본이다. 낭독에는 첫 머리 하나만 남긴다.
  const hidden = copy > 0;
  return (
    <div
      role={hidden ? undefined : 'row'}
      aria-hidden={hidden ? 'true' : undefined}
      className='awards-cols awards-list-head h-row border-b border-line px-5 text-label text-ink-3'
    >
      {COLUMNS.map((column) => (
        <span
          key={column.label}
          role={hidden ? undefined : 'columnheader'}
          className={cn('awards-head-cell', column.right && 'text-right')}
        >
          {column.label}
        </span>
      ))}
    </div>
  );
}

function Missing({ why }: { readonly why: string }) {
  return (
    <>
      <span aria-hidden='true'>–</span>
      <span className='sr-only'>{why}</span>
    </>
  );
}

function AwardRow({ row }: { readonly row: AwardRowView }) {
  return (
    <div
      role='row'
      data-slot='award-row'
      className='awards-cols h-full rounded-row px-5 text-label text-ink-1 hover:bg-press'
    >
      <div role='cell' className='awards-cell-time text-ink-2 tabular-nums'>
        {row.time}
      </div>
      <div role='cell' className='awards-cell-school min-w-0'>
        <Link
          href={buildAuctionRoute({ auctionId: row.auctionId })}
          className='block truncate font-medium underline decoration-line underline-offset-4 hover:decoration-ink-3'
        >
          {row.school}
          <span className='sr-only'> 공고 상세</span>
        </Link>
        {row.bidNo === null ? null : (
          <span className='awards-bid-no block truncate text-ink-3 tabular-nums'>
            <span className='sr-only'>공고번호 </span>
            {row.bidNo}
          </span>
        )}
        <span aria-hidden='true' className='awards-second block truncate text-ink-2'>
          {row.areas} · {row.winner ?? '업체 모름'} · {row.participants}
        </span>
      </div>
      <div role='cell' className='awards-cell-area truncate text-ink-2'>
        {row.areas}
      </div>
      <div role='cell' title={row.winner ?? undefined} className='awards-cell-winner truncate'>
        {row.winner ?? <Missing why='낙찰 업체를 가릴 수 없음' />}
      </div>
      <div role='cell' className='awards-cell-count text-right text-ink-2 tabular-nums'>
        {row.participants}
      </div>
      <div role='cell' className='awards-cell-rate text-right font-medium tabular-nums'>
        {row.awarded ?? <Missing why='낙찰 값 모름' />}
      </div>
    </div>
  );
}

const noop = () => undefined;

export function AwardsList({ groups }: { readonly groups: readonly AwardGroupView[] }) {
  const heads = new Map(groups.map((group) => [group.key, group.head]));
  const slotCount = groups.reduce((sum, group) => sum + group.rows.length + 1, 0);
  const streamVars: Record<string, string> = {};
  for (let k = 2; k <= MAX_STREAMS; k += 1)
    streamVars[`--n${k}`] = String(streamCountOf(slotCount, k));
  return (
    <div
      role='table'
      aria-label='내 지역 다른 공고 낙찰 · 개찰 시각 순'
      className='awards-streams mt-2'
      style={streamVars as CSSProperties}
    >
      <div className='awards-list-heads'>
        {Array.from({ length: MAX_STREAMS }, (_unused, copy) => (
          <ColumnHead key={copy} copy={copy} />
        ))}
      </div>
      <LiveList<AwardRowView>
        semantics='rowgroup'
        className='awards-list'
        streams={MAX_STREAMS}
        groups={groups}
        rowKey={(row) => row.key}
        renderRow={(row) => <AwardRow row={row} />}
        renderHead={(group, { continued }) => {
          const head = heads.get(group.key);
          if (head === undefined) return null;
          return (
            <div role={continued ? undefined : 'row'} className='flex h-full items-end px-5 pb-2'>
              <span
                role={continued ? undefined : 'rowheader'}
                className='flex items-baseline gap-3 text-body font-bold tracking-tight text-ink-1'
              >
                {head.title}
                <span className='text-label font-normal tracking-normal text-ink-2'>
                  {head.count}
                </span>
              </span>
            </div>
          );
        }}
        flash={null}
        focus={null}
        onReadingChange={noop}
      />
    </div>
  );
}
