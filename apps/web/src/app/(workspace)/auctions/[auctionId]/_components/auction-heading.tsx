/**
 * @module 책임: 공고 상세 머리 — 학교 이름(학교 화면 링크) 제목, 기초금액과 짧은 글들, 학교 위치 한 줄과 `지도에서 보기`, 오른쪽 사실 칸 — 을 그린다.
 */
import Link from 'next/link';

import { cn } from '@/shared/lib/cn';
import { FactList } from '@/shared/ui/fact-list';
import { Icons } from '@/shared/ui/icons';

import type { HeadingView } from '../_utils/heading-view';

const NOTE_TONE = {
  plain: 'text-ink-1 font-semibold',
  soon: 'text-caution font-semibold',
  quiet: 'text-ink-3'
} as const;

export function AuctionHeading({ view }: { readonly view: HeadingView }) {
  return (
    <div className='flex flex-wrap items-start justify-between gap-x-8 gap-y-3'>
      <div className='grid min-w-0 gap-1'>
        <h1 id='auction-title' className='text-title font-extrabold tracking-tight text-ink-1'>
          {view.schoolHref === null ? (
            view.name
          ) : (
            <Link href={view.schoolHref} className='hover:underline'>
              {view.name}
            </Link>
          )}
        </h1>
        <p className='flex flex-wrap items-baseline gap-x-3 gap-y-1'>
          <span className='text-heading font-extrabold text-ink-1 tabular-nums'>
            {view.baseText}
          </span>
          {view.notes.map((note) => (
            <span key={note.text} className={cn('text-table tabular-nums', NOTE_TONE[note.tone])}>
              {note.text}
            </span>
          ))}
        </p>
        {view.location === null ? null : (
          <p
            data-slot='school-location'
            className='flex flex-wrap items-baseline gap-x-2 text-table text-ink-2'
          >
            <span>{view.location.text}</span>
            <a
              href={view.location.mapHref}
              target='_blank'
              rel='noopener noreferrer'
              aria-label='지도에서 보기, 새 창으로 열림'
              className='inline-flex items-center gap-0.5 font-semibold text-ink-2 hover:text-ink-1 hover:underline'
            >
              지도에서 보기
              <Icons.externalLink aria-hidden className='size-3.5' />
            </a>
          </p>
        )}
      </div>
      <FactList items={view.facts} className='max-w-xl tabular-nums md:justify-end' />
    </div>
  );
}
