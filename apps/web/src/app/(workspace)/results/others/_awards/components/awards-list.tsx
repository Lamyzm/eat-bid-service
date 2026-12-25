/**
 * @module 책임: 결과 `내 지역 최근 30일 낙찰` 표 틀(열 머리)과 개찰일 묶음 목록을 그린다. 넓은 창의 줄기 나눔은 `live-list`가 맡는다 — 이 목록은
 * 즉시 반영이 없어 새 줄 강조·붙들기를 쓰지 않는다.
 */
'use client';

import Link from 'next/link';
import type { CSSProperties } from 'react';

import { LiveList, streamCountOf } from '@/capabilities/live-intake';
import { cn } from '@/shared/lib/cn';
import { buildAuctionRoute } from '@/routing/auction';
import { buildSchoolRoute } from '@/routing/school';

import { FirmName } from '@/app/(workspace)/results/_components/firm-name';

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
  const hidden = copy > 0;
  return (
    <div
      role={hidden ? undefined : 'row'}
      aria-hidden={hidden ? 'true' : undefined}
      className='awards-cols awards-list-head h-row px-(--spacing-cell-first) text-table text-ink-3'
    >
      {COLUMNS.map((column) => (
        <span
          key={column.label}
          role={hidden ? undefined : 'columnheader'}
          className={cn(column.right && 'text-right')}
        >
          {column.label}
        </span>
      ))}
    </div>
  );
}

/**
 * 줄의 링크는 미리 불러오지 않는다. 목록이 화면에 들어오는 순간 줄마다 공고·학교 화면을 서버에서 그려 첫 화면과 서버를 다투었다(2026-12-19
 * 운영 측정, 탭을 연 직후 미리 불러오기 11건). 누를 때 읽는다.
 */
function AwardRow({ row }: { readonly row: AwardRowView }) {
  return (
    <div
      role='row'
      data-slot='award-row'
      className='awards-cols h-full rounded-row border-b border-line px-(--spacing-cell-first) text-table font-medium text-ink-1 hover:bg-press'
    >
      <div role='cell' className='awards-cell-time font-normal text-ink-3 tabular-nums'>
        <Link
          href={buildAuctionRoute({ auctionId: row.auctionId })}
          prefetch={false}
          className='hover:text-ink-1'
        >
          {row.time}
          <span className='sr-only'> 개찰 {row.school} 공고 상세</span>
        </Link>
      </div>
      <div role='cell' className='awards-cell-school flex min-w-0 items-baseline gap-2'>
        <Link
          href={buildSchoolRoute({ organizationId: row.organizationId })}
          prefetch={false}
          className='min-w-0 truncate font-semibold hover:underline'
        >
          {row.school}
        </Link>
        {row.bidNo === null ? null : (
          <span className='awards-bid-no shrink-0 font-normal text-ink-3 tabular-nums'>
            {row.bidNo}
          </span>
        )}
      </div>
      <div role='cell' className='awards-cell-area truncate font-normal text-ink-2'>
        {row.areas}
      </div>
      <div role='cell' className='awards-cell-winner truncate font-semibold' title={row.winner}>
        <FirmName name={row.winner} />
      </div>
      {/* 참여 수는 따로 된 열이다(core9). 두 줄 꼴(좁은 폭)은 열 머리가 눈에서만 숨으므로 칸 안의 `참여` 말은 눈에만 둔다 — 낭독은 열 머리가 말한다. */}
      <div role='cell' className='awards-cell-part text-right font-normal text-ink-2 tabular-nums'>
        <span aria-hidden='true' className='awards-part-word'>
          참여{' '}
        </span>
        {row.participants}
      </div>
      <div role='cell' className='awards-cell-rate text-right tabular-nums'>
        {row.awarded}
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
      aria-label='내 지역 최근 30일 낙찰'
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
            <div
              role={continued ? undefined : 'row'}
              className='flex h-full items-end gap-2 px-(--spacing-cell-first) pb-1.5 text-label font-bold text-ink-1'
            >
              <span
                role={continued ? undefined : 'rowheader'}
                className='flex items-baseline gap-2'
              >
                {head.title}
                <span className='text-table font-medium text-ink-3'>{head.count}</span>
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
