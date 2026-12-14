/**
 * @module 책임: 즉시 반영 목록의 머리 한 줄 — 건수 문장(`role="status"`)·마지막 수집 글·기다림 칩(`새 N건 · 맨 위로`·다시 읽기·조건 밖)·
 * 자동 반영 멈춤 단추 — 을 그린다(web redesign 02 §2.4, 09 §9.2). view만 그리고 판정하지 않는다.
 *
 * 머리는 높이가 한 줄로 고정이라 글이 바뀌어도 아래 목록을 밀지 않는다. 기다림 칸은 비었을 때도 자리를 잡아 둔다.
 */
'use client';

import type { ReactNode } from 'react';

import { EAT_SITE_URL } from '@/shared/lib/external-urls';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';
import { Toggle } from '@/shared/ui/toggle';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip';
import { PAUSE_LABEL, type IntakeHeaderView } from '../utils/present-intake-header';
import type { IntakeLaneView } from '../utils/present-intake';

export interface IntakeHeaderProps {
  readonly view: IntakeHeaderView;
  readonly onTogglePause: () => void;
  /** `새 N건 · 맨 위로`. 기다리는 줄을 끼우고 초점을 그 줄로 옮긴다. */
  readonly onRelease: () => void;
  /** `새 공고가 있어요 · 다시 읽기`. 화면이 목록을 새로 읽는다. */
  readonly onReload: () => void;
  /** 들어온 줄이 조건 밖일 때 옆에 두는 `조건 지우기`(화면 몫). */
  readonly clearConditions?: ReactNode;
  readonly className?: string;
}

export function IntakeHeader({
  view,
  onTogglePause,
  onRelease,
  onReload,
  clearConditions,
  className
}: IntakeHeaderProps) {
  return (
    <div
      data-slot='intake-header'
      className={cn(
        'flex h-chip min-w-0 items-center justify-end gap-3 whitespace-nowrap',
        className
      )}
    >
      <WaitingSlot
        view={view}
        onRelease={onRelease}
        onReload={onReload}
        clearConditions={clearConditions}
      />
      {/* 건수가 바뀔 때만 글이 바뀐다. 경과 시각은 이 밖에 두어 1분마다 늙어도 낭독기가 다시 읽지 않는다. */}
      <p role='status' aria-atomic='true' className='text-label text-ink-2 max-sm:sr-only'>
        {view.arrived}
      </p>
      <LaneText lane={view.lane} />
      <Tooltip>
        <TooltipTrigger
          render={
            <Toggle
              size='sm'
              aria-label={PAUSE_LABEL}
              pressed={view.paused}
              onPressedChange={onTogglePause}
            />
          }
        >
          {view.paused ? <Icons.play aria-hidden /> : <Icons.pause aria-hidden />}
        </TooltipTrigger>
        <TooltipContent variant='kit'>{view.pauseHint}</TooltipContent>
      </Tooltip>
    </div>
  );
}

function WaitingSlot({
  view,
  onRelease,
  onReload,
  clearConditions
}: Pick<IntakeHeaderProps, 'view' | 'onRelease' | 'onReload' | 'clearConditions'>) {
  const waiting = view.waiting;
  switch (waiting.kind) {
    case 'reload':
      return (
        <Button variant='chip-brand' onClick={onReload}>
          {waiting.text}
        </Button>
      );
    case 'queued':
      return (
        <Button variant='chip-brand' onClick={onRelease}>
          {waiting.text}
        </Button>
      );
    case 'outside':
      return (
        <span className='inline-flex items-center gap-2 text-label text-ink-2'>
          {waiting.text}
          {clearConditions}
        </span>
      );
    case 'none':
      // 칩이 나타날 때 옆 글이 밀리지 않게 빈 칩 자리를 잡아 둔다. 보이지 않고 읽히지도 않는다.
      return (
        <span aria-hidden='true' className='invisible inline-flex h-chip px-chip text-table'>
          새 0건 · 맨 위로
        </span>
      );
  }
}

function LaneText({ lane }: { readonly lane: IntakeLaneView }) {
  if (lane.kind === 'late') {
    return (
      <span className='inline-flex min-w-0 items-center gap-2 text-label'>
        <strong className='font-semibold text-danger'>{lane.label}</strong>
        <span className='truncate text-ink-2'>{lane.text}</span>
        <a
          href={EAT_SITE_URL}
          target='_blank'
          rel='noopener noreferrer'
          className='inline-flex items-center gap-1 font-semibold text-brand-strong hover:underline'
        >
          {lane.actionLabel}
          <Icons.externalLink aria-hidden className='size-3.5' />
          <span className='sr-only'>(새 창)</span>
        </a>
      </span>
    );
  }
  return <span className='min-w-0 truncate text-label text-ink-3 tabular-nums'>{lane.text}</span>;
}
