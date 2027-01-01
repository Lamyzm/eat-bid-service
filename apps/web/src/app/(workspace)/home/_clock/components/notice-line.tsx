/** @module 책임: 펼친 목록의 공고 한 줄 — 학교와 품목, 기초금액이나 개찰 시각, 지금 할 말, 사업장마다의 값 — 을 그린다. 학교 줄을 누르면 그 공고로 간다. */
'use client';

import Link from 'next/link';

import { OpenValueMark } from '@/entities/bid-value-cell/components/open-value-mark';
import { cn } from '@/shared/lib/cn';
import { Icons } from '@/shared/ui/icons';

import { useAuctionRoute } from '@/app/(workspace)/home/_hooks/use-auction-route';
import type { LineNotice } from '../utils/day-notices';
import { lineWords, type NoticeValues } from '../utils/day-values';
import { noticeFact, resultWord } from '../utils/notice-word';
import { NoticeStatus } from './notice-status';
import { OwnValue, ValueGrid } from './value-grid';

export function NoticeLine({
  notice,
  today,
  values,
  isMany,
  nameOf
}: {
  readonly notice: LineNotice;
  readonly today: string;
  readonly values: NoticeValues;
  readonly isMany: boolean;
  readonly nameOf: (businessId: string) => string;
}) {
  const auctionRoute = useAuctionRoute();
  const { auctionId, organization, subject } = notice;
  const fact = noticeFact(notice, today);
  return (
    <li className='border-t border-line pt-1.5 pb-2 first:border-t-0'>
      <Link
        href={auctionRoute(auctionId)}
        // 하루 수십 줄이 한꺼번에 상세를 미리 받지 않게 한다.
        prefetch={false}
        className='flex min-h-11 items-center gap-2 rounded-row px-2 hover:bg-press focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand focus-visible:outline-solid lg:min-h-10'
      >
        {/* 자리가 모자라면 품목부터 줄이고, 금액이나 시각까지 설 자리가 없으면 통째로 이름 아래로 내린다. 그래서 이름은 줄 하나를 다 써도 모자랄 때만 줄어든다. */}
        <span
          className='flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2.5 text-label text-ink-2'
          title={[organization, subject.full, [fact?.label, fact?.text].filter(Boolean).join(' ')]
            .filter(Boolean)
            .join(', ')}
        >
          <b className='max-w-full min-w-0 truncate text-subhead font-bold tracking-tight text-ink-1'>
            {organization}
          </b>{' '}
          <span
            className={cn(
              'flex max-w-max min-w-0 lg:grow',
              // 이 폭이 이름 옆에 서지 못하면 아래로 내려간다.
              fact !== null && (fact.label === null ? 'lg:basis-32' : 'lg:basis-44')
            )}
          >
            <span className='truncate'>{subject.text}</span>
            {fact === null ? null : (
              <span className='shrink-0 whitespace-pre'>
                {', '}
                {fact.label === null ? null : <span className='max-lg:hidden'>{fact.label} </span>}
                {fact.text}
              </span>
            )}
          </span>
        </span>
        <LineEnd notice={notice} values={values} isMany={isMany} />
        <Icons.chevronRight aria-hidden className='size-4 shrink-0 text-ink-3' />
      </Link>
      {values.kind === 'grid' ? <ValueGrid values={values} nameOf={nameOf} /> : null}
    </li>
  );
}

function LineEnd({
  notice,
  values,
  isMany
}: {
  readonly notice: LineNotice;
  readonly values: NoticeValues;
  readonly isMany: boolean;
}) {
  switch (values.kind) {
    case 'unopened':
      return <OpenValueMark />;
    case 'one':
      return (
        <>
          <OwnValue value={values.value} />
          {notice.result === null ? null : <NoticeStatus word={resultWord(notice.result)} />}
        </>
      );
    case 'grid':
    case 'none':
      return lineWords(notice, values, isMany).map((word) => (
        <NoticeStatus key={word.text} word={word} />
      ));
  }
}
