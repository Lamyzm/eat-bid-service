/**
 * @module 책임: 즉시 반영 목록의 머리 한 줄 — 건수 문장(`role="status"`)·마지막 수집 글·기다림 칩(`새 공고 N건 · 맨 위로`·불러오기·조건으로 숨김)·
 * 자동 반영 멈춤 단추 — 을 그린다(web redesign 02 §2.4, 09 §9.2). view만 그리고 판정하지 않는다.
 *
 * 머리 높이는 고정이라 글이 바뀌어도 아래 목록을 밀지 않는다. 넓은 폭은 한 줄이고, 좁은 폭(sm 아래)은 늘 두 줄 — 위는 기다림 칩,
 * 아래는 갈래 글과 멈춤 — 이다. 칩이 없을 때도 위 줄 높이를 비워 두어 칩이 나타나도 높이가 그대로다. 오른쪽 맞춤이라 왼쪽에 칩이
 * 나타나도 오른쪽 글은 움직이지 않는다.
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
  /** `새 공고 N건 · 맨 위로`. 기다리는 줄을 끼우고 초점을 그 줄로 옮긴다. */
  readonly onRelease: () => void;
  /** `새 공고 불러오기`. 화면이 목록을 새로 읽는다. */
  readonly onReload: () => void;
  /** 들어온 줄이 지금 조건에 안 맞을 때 옆에 두는 `조건 지우기`(화면 몫). */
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
        'flex min-w-0 items-center justify-end gap-3 whitespace-nowrap max-sm:flex-col max-sm:items-end max-sm:gap-2',
        className
      )}
    >
      <div className='flex h-chip min-w-0 items-center justify-end gap-3'>
        <WaitingSlot
          view={view}
          onRelease={onRelease}
          onReload={onReload}
          clearConditions={clearConditions}
        />
        {/* 건수가 바뀔 때만 글이 바뀐다. 경과 시각은 이 밖에 두어 1분마다 늙어도 낭독기가 다시 읽지 않는다. */}
        {/* 칩(`새 공고 N건 · 맨 위로`)이 같은 수를 말하는 동안은 눈에서만 감춘다 — 두 번 읽히지 않게. 낭독은 그대로 받는다. */}
        <p
          role='status'
          aria-atomic='true'
          className={cn(
            'text-label text-ink-2 max-sm:sr-only',
            view.waiting.kind === 'queued' && 'sr-only'
          )}
        >
          <span key={view.arrivedKey ?? 'none'}>{view.arrived}</span>
        </p>
      </div>
      <div className='flex h-chip max-w-full min-w-0 items-center justify-end gap-3'>
        {/* 멈춘 동안은 그림(▶)만으로 상태를 말하지 않고 글로도 말한다(core9 paused). 낭독은 단추의 눌림 상태가 이미 말한다. */}
        {view.paused ? (
          <span aria-hidden='true' className='shrink-0 text-label font-semibold text-ink-1'>
            {PAUSE_LABEL}
          </span>
        ) : null}
        <IntakeLaneText lane={view.lane} />
        <Tooltip>
          <TooltipTrigger
            render={
              <Toggle
                size='sm'
                aria-label={PAUSE_LABEL}
                pressed={view.paused}
                onPressedChange={onTogglePause}
                className={cn(PAUSE_CHIP, TOUCH_REACH)}
              />
            }
          >
            {view.paused ? <Icons.play aria-hidden /> : <Icons.pause aria-hidden />}
          </TooltipTrigger>
          <TooltipContent variant='kit'>{view.pauseHint}</TooltipContent>
        </Tooltip>
      </div>
    </div>
  );
}

/**
 * 멈춤 단추는 부품판 회색 칩 꼴(28 정사각·반경 7·회색 면)이다(core9 `.chip`). 멈춘 동안도 면은 그대로 두고 그림(⏸ ↔ ▶)과 이름이 상태를
 * 말한다 — Toggle 기본의 눌림 면을 칠하면 멈춤만 다른 단추처럼 보인다. 초점 고리도 부품판 꼴로 맞춘다.
 */
const PAUSE_CHIP =
  'h-chip min-w-7 shrink-0 rounded-chip bg-press px-0 text-ink-1 hover:bg-line aria-pressed:bg-press aria-pressed:hover:bg-line data-[state=on]:bg-press focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';

/**
 * 좁은 폭(손가락)에서만 누름 자리를 넓힌다. 보이는 크기는 그대로다. 위아래는 두 줄 사이 간격(8px)의 절반씩만 넓혀 칩과 멈춤 단추의
 * 누름 자리가 겹치지 않게 한다.
 */
const TOUCH_REACH =
  'relative max-sm:after:absolute max-sm:after:-inset-x-2 max-sm:after:-inset-y-1';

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
        <Button variant='chip-brand' onClick={onReload} className={cn('shrink-0', TOUCH_REACH)}>
          {waiting.text}
        </Button>
      );
    case 'queued':
      return (
        <Button variant='chip-brand' onClick={onRelease} className={cn('shrink-0', TOUCH_REACH)}>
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
      return null;
  }
}

/** 갈래 하나의 수집 상태 글(보통·수집 중·늦음·모름)이다. 오늘 수집 머리처럼 두 갈래를 나란히 두는 화면이 따로 쓴다. */
export function IntakeLaneText({ lane }: { readonly lane: IntakeLaneView }) {
  if (lane.kind === 'late') {
    return (
      <span className='inline-flex min-w-0 items-center gap-2 text-label'>
        <strong className='shrink-0 font-semibold text-danger'>{lane.label}</strong>
        <span className='truncate text-ink-2'>{lane.text}</span>
        <a
          href={EAT_SITE_URL}
          target='_blank'
          rel='noopener noreferrer'
          className='inline-flex shrink-0 items-center gap-1 font-semibold text-brand-strong hover:underline'
        >
          {lane.actionLabel}
          <Icons.externalLink aria-hidden className='size-3.5' />
          <span className='sr-only'>(새 창)</span>
        </a>
      </span>
    );
  }
  if (lane.kind === 'unknown') {
    // 줄표만 두면 낭독기가 "마이너스"로 읽는다. 눈에는 줄표, 귀에는 확인할 수 없다는 말을 준다.
    return (
      <span className='min-w-0 truncate text-label text-ink-3'>
        <span aria-hidden='true'>{lane.text}</span>
        <span className='sr-only'>마지막 수집 시각 확인 불가</span>
      </span>
    );
  }
  return <span className='min-w-0 truncate text-label text-ink-3 tabular-nums'>{lane.text}</span>;
}
