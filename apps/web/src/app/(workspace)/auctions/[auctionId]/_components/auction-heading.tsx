/**
 * @module 책임: 공고 상세 머리 — 학교 이름(학교 화면 링크) 제목, 기초금액과 짧은 글들, 학교 위치 한 줄과 `지도에서 보기`, 오른쪽 사실 칸(두 쌍씩
 * 세로로 묶고 묶음 사이에 세로줄, core9 시안) — 을 그린다.
 */
import Link from 'next/link';
import { Fragment } from 'react';

import { cn } from '@/shared/lib/cn';
import { Badge } from '@/shared/ui/badge';
import { Icons } from '@/shared/ui/icons';
import { Skeleton } from '@/shared/ui/skeleton';

import type { HeadingView } from '../_utils/heading-view';

const NOTE_TONE = {
  plain: 'text-ink-1 font-semibold',
  soon: 'text-caution font-semibold',
  quiet: 'text-ink-3'
} as const;

type Fact = HeadingView['facts'][number];

/**
 * 사실 쌍을 둘씩 묶는다. 묶음 하나가 두 줄 칸이고, 좁으면 묶음째 다음 줄로 내려간다. 홀수면 첫 묶음을 하나로 두어 뒤 묶음이 시안의 짝
 * (품목·마감)을 지킨다.
 */
function pairs(items: readonly Fact[]): readonly (readonly Fact[])[] {
  const head = items.length % 2 === 1 ? [items.slice(0, 1)] : [];
  const rest = items.slice(head.length);
  return [
    ...head,
    ...rest.flatMap((_item, index) => (index % 2 === 0 ? [rest.slice(index, index + 2)] : []))
  ];
}

// 묶음마다 `dl` 하나다. `dl` 안 `div` 하나에는 `dt`·`dd` 한 쌍만 들어갈 수 있어 두 쌍 묶음을 `div`로 감쌀 수 없다.
function HeadingFacts({ items }: { readonly items: readonly Fact[] }) {
  return (
    <div
      data-slot='heading-facts'
      className='flex flex-wrap gap-y-1 text-table tabular-nums md:justify-end'
    >
      {pairs(items).map((group) => (
        <dl
          key={group[0]?.term}
          className='grid grid-cols-[auto_auto] content-start gap-x-3 gap-y-0.5 border-l border-line px-4 first:border-l-0 first:pl-0 last:pr-0'
        >
          {group.map((item) => (
            <Fragment key={item.term}>
              <dt className='text-ink-3'>{item.term}</dt>
              <dd className='font-medium text-ink-1'>
                {item.detail === null ? (
                  <>
                    <Skeleton className='inline-block h-4 w-14 align-middle' />
                    <span className='sr-only'>명단 나오기 전</span>
                  </>
                ) : (
                  item.detail
                )}
              </dd>
            </Fragment>
          ))}
        </dl>
      ))}
    </div>
  );
}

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
          {view.notes.map((note) =>
            note.tone === 'badge' ? (
              <Badge key={note.text} variant='kit'>
                {note.text}
              </Badge>
            ) : (
              <span key={note.text} className={cn('text-table tabular-nums', NOTE_TONE[note.tone])}>
                {note.text}
              </span>
            )
          )}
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
      <HeadingFacts items={view.facts} />
    </div>
  );
}
