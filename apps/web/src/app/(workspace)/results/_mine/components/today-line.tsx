/**
 * @module 책임: 머리 판의 `오늘 개찰` 한 줄 — 들어온 결과 문장(`role=status`)·마지막 수집·명단 대기 칩·기다림 칩·`자동 반영 멈추기` — 을
 * 그린다(시안 R3 `#todayline`). 매분 늙는 `마지막 수집`은 status 밖에 두어 낭독기가 건수가 바뀔 때만 읽는다.
 */
'use client';

import type { Route } from 'next';
import Link from 'next/link';

import type { IntakeLaneView } from '@/capabilities/live-intake';
import { EAT_SITE_URL } from '@/shared/lib/external-urls';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';

export interface TodayLineProps {
  readonly sentence: string;
  readonly lane: IntakeLaneView;
  /** 오늘 명단을 기다리는 공고 수와 그 공고만 보는 주소. 0이면 칩을 두지 않는다. */
  readonly pending: { readonly count: number; readonly href: Route } | null;
  /** 서버가 바뀐 줄이 너무 많다고 하면 목록을 새로 읽는 칩, 걸어 둔 조건 밖 결과가 오면 그 수의 글. */
  readonly waiting:
    | { readonly kind: 'reload'; readonly text: string }
    | { readonly kind: 'outside'; readonly text: string }
    | null;
  readonly paused: boolean;
  /** 멈춘 동안 받아 둔 결과가 있다. 다시 켜기 단추만 면을 채운다. */
  readonly queued: boolean;
  readonly onTogglePause: () => void;
  readonly onReload: () => void;
}

export function TodayLine({
  sentence,
  lane,
  pending,
  waiting,
  paused,
  queued,
  onTogglePause,
  onReload
}: TodayLineProps) {
  return (
    <div
      data-slot='today-line'
      className='mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-label text-ink-2 max-sm:mt-3 max-sm:gap-x-3 max-sm:gap-y-1.5'
    >
      <span className='whitespace-nowrap text-ink-3'>오늘 개찰</span>
      {/* 빈 동안에도 낭독 트리에 남겨 그날 첫 결과가 들어오는 순간을 알린다(빈 영역이 새로 생기면 낭독기가 읽지 않는다). */}
      <p role='status' aria-atomic='true' className='m-0 font-medium text-ink-1 empty:sr-only'>
        {sentence}
      </p>
      <LaneText lane={lane} dot={sentence !== ''} />
      {pending === null ? null : (
        <Link
          href={pending.href}
          className='inline-flex h-7 items-center rounded-focus bg-press px-2.5 font-medium whitespace-nowrap text-ink-2 hover:bg-line hover:text-ink-1'
        >
          명단 대기 {pending.count}건
        </Link>
      )}
      {waiting === null ? null : waiting.kind === 'reload' ? (
        <Button variant='chip-brand' onClick={onReload}>
          {waiting.text}
        </Button>
      ) : (
        <span className='whitespace-nowrap'>{waiting.text}</span>
      )}
      <span className='flex-1 max-sm:hidden' />
      {/* 단추 글이 상태를 말한다(aria-pressed를 겹치지 않는다). 기다리는 결과가 있을 때만 다시 켜기 단추가 면을 채운다. */}
      <Button
        variant={paused && queued ? 'chip-brand' : 'ghost'}
        size='sm'
        onClick={onTogglePause}
        className='font-medium text-ink-2 max-sm:-ml-2 max-sm:px-2'
      >
        {paused ? '자동 반영 다시 켜기' : '자동 반영 멈추기'}
      </Button>
    </div>
  );
}

/** 마지막 수집 글. 30분을 넘기면 서버가 `late`라 하고, 글을 한 단 진하게 + eaT 확인 길(수집이 멈춘 것과 결과가 없는 것을 가른다). */
function LaneText({
  lane,
  dot: withDot
}: {
  readonly lane: IntakeLaneView;
  readonly dot: boolean;
}) {
  const dot = !withDot ? null : (
    <span aria-hidden='true' className='text-ink-3'>
      ·
    </span>
  );
  if (lane.kind === 'late')
    return (
      <span className='inline-flex items-center gap-2 whitespace-nowrap tabular-nums'>
        {dot}
        <span className='font-medium text-ink-1'>{lane.text}</span>
        <a
          href={EAT_SITE_URL}
          target='_blank'
          rel='noopener noreferrer'
          className='inline-flex items-center gap-0.5 font-medium text-ink-1 hover:underline hover:decoration-line hover:underline-offset-4'
        >
          {lane.actionLabel}
          <Icons.externalLink aria-hidden className='size-3.5 text-ink-3' />
          <span className='sr-only'>(새 창)</span>
        </a>
      </span>
    );
  if (lane.kind === 'unknown')
    return (
      <span className='inline-flex items-center gap-2 whitespace-nowrap'>
        {dot}
        <span aria-hidden='true'>{lane.text}</span>
        <span className='sr-only'>마지막 수집 시각 확인 불가</span>
      </span>
    );
  return (
    <span className='inline-flex items-center gap-2 whitespace-nowrap tabular-nums'>
      {dot}
      {lane.text}
    </span>
  );
}
