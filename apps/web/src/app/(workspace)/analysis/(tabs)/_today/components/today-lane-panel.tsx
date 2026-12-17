/**
 * @module 책임: 오늘 수집 한 칸의 판 — 칸 머리(제목·기준 글·기다림 칩·건수 문장), 회차 묶음 즉시 반영 목록, 빈 칸, 다음 쪽 — 을 그린다.
 * 줄의 생김새는 칸(새 공고·개찰 결과)이 `renderRow`로 준다.
 *
 * 판에 `data-live-region`을 단다 — 초점이 목록에서 머리 칩으로 옮겨도 읽는 중으로 보아야 칩을 누르는 동안 자동 반영이 칩을 지우지 않는다.
 */
'use client';

import type { ReactNode } from 'react';

import { LiveList, type IntakeHeaderView, type LiveGroup } from '@/capabilities/live-intake';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';

import type { RunMoreView, TodayItem } from '../utils/present-today-lists';
import { RunMoreRow } from './run-more-row';

export interface TodayLanePanelProps<View extends { readonly key: string }> {
  readonly id: string;
  readonly title: string;
  /** 칸 머리 아래 기준 글 `받은 시각 순 · 기초금액`. 시도를 고르면 앞에 `경남만`이 붙는다. */
  readonly basis: string;
  readonly header: IntakeHeaderView;
  readonly groups: readonly LiveGroup<TodayItem<View>>[];
  readonly flash: { readonly id: number; readonly keys: readonly string[] } | null;
  readonly focus: { readonly id: number; readonly key: string } | null;
  readonly onRelease: () => void;
  readonly onReadingChange: (reading: boolean) => void;
  readonly onExpand: (runId: string) => void;
  readonly renderRow: (row: View) => ReactNode;
  readonly more: { readonly loading: boolean; readonly load: () => void } | null;
  readonly empty: { readonly title: string; readonly action?: ReactNode };
  readonly className?: string;
}

const isMore = (item: TodayItem<unknown>): item is RunMoreView =>
  typeof item === 'object' && item !== null && (item as { kind?: string }).kind === 'more';

export function TodayLanePanel<View extends { readonly key: string }>({
  id,
  title,
  basis,
  header,
  groups,
  flash,
  focus,
  onRelease,
  onReadingChange,
  onExpand,
  renderRow,
  more,
  empty,
  className
}: TodayLanePanelProps<View>) {
  const titleId = `${id}-title`;
  const rowCount = groups.reduce((sum, group) => sum + group.rows.length, 0);
  return (
    <section
      aria-labelledby={titleId}
      data-live-region=''
      className={cn('flex flex-col rounded-panel bg-panel px-2 pt-4 pb-2 shadow-panel', className)}
    >
      <div className='flex min-h-12 items-start justify-between gap-3 px-3 pb-2'>
        <div className='flex min-w-0 flex-col gap-0.5'>
          <h2 id={titleId} className='text-label font-bold text-ink-1'>
            {title}
          </h2>
          <p className='truncate text-table text-ink-3'>{basis}</p>
        </div>
        <div className='flex h-chip shrink-0 items-center gap-2'>
          {header.waiting.kind === 'queued' ? (
            <Button variant='chip-brand' size='chip' onClick={onRelease}>
              {header.waiting.text}
            </Button>
          ) : null}
          {/* 건수가 바뀔 때만 글이 바뀐다. 칩이 같은 수를 말하는 동안은 눈에서만 감춘다. */}
          <p
            role='status'
            aria-atomic='true'
            className={cn(
              'text-table text-ink-2',
              header.waiting.kind === 'queued' ? 'sr-only' : 'max-sm:sr-only'
            )}
          >
            <span key={header.arrivedKey ?? 'none'}>{header.arrived}</span>
          </p>
        </div>
      </div>
      {rowCount === 0 ? (
        <EmptyState title={empty.title} action={empty.action} />
      ) : (
        <LiveList<TodayItem<View>>
          label={title}
          className='today-list'
          groups={groups}
          rowKey={(item) => item.key}
          renderRow={(item) =>
            isMore(item) ? <RunMoreRow item={item} onExpand={onExpand} /> : renderRow(item as View)
          }
          flash={flash}
          focus={focus}
          onReadingChange={onReadingChange}
        />
      )}
      {more === null || rowCount === 0 ? null : (
        <div className='flex justify-center pt-3 pb-1'>
          <Button
            variant='neutral'
            size='md'
            disabled={more.loading}
            aria-busy={more.loading || undefined}
            onClick={more.load}
          >
            더 보기
          </Button>
        </div>
      )}
    </section>
  );
}
