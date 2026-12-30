/** @module 책임: 펼친 목록의 공고 한 줄 — 학교와 품목, 기초금액, 지금 할 말, 사업장마다의 값 — 을 그린다. 학교 줄을 누르면 그 공고로 간다. */
import Link from 'next/link';

import { OpenValueMark } from '@/entities/bid-value-cell/components/open-value-mark';
import { buildAuctionRoute } from '@/routing/auction';
import { formatWonAmount } from '@/shared/lib/number-format';
import { Icons } from '@/shared/ui/icons';

import type { DayNotice } from '../utils/day-notices';
import { lineWords, type NoticeValues } from '../utils/day-values';
import { NoticeStatus } from './notice-status';
import { OwnValue, ValueGrid } from './value-grid';

export function NoticeLine({
  notice,
  values,
  isMany,
  nameOf
}: {
  readonly notice: DayNotice;
  readonly values: NoticeValues;
  readonly isMany: boolean;
  readonly nameOf: (businessId: string) => string;
}) {
  const { auctionId, organization, subject, baseAmount } = notice;
  return (
    <li className='border-t border-line pt-1.5 pb-2 first:border-t-0'>
      <Link
        href={buildAuctionRoute({ auctionId })}
        // 하루 수십 줄이 한꺼번에 상세를 미리 받지 않게 한다.
        prefetch={false}
        className='flex min-h-11 items-center gap-2 rounded-row px-2 hover:bg-press focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand focus-visible:outline-solid lg:min-h-10'
      >
        <span className='min-w-0 flex-1 truncate text-label text-ink-2' title={subject.full}>
          <b className='mr-2.5 text-subhead font-bold tracking-tight text-ink-1'>{organization}</b>
          {subject.text}
          {baseAmount === null ? null : (
            <>
              , <span className='max-sm:hidden'>기초금액 </span>
              {formatWonAmount(baseAmount)}
            </>
          )}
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
  readonly notice: DayNotice;
  readonly values: NoticeValues;
  readonly isMany: boolean;
}) {
  switch (values.kind) {
    case 'unopened':
      return <OpenValueMark />;
    case 'one':
      return <OwnValue value={values.value} />;
    case 'grid':
    case 'none':
      return lineWords(notice, values, isMany).map((word) => (
        <NoticeStatus key={word.text} word={word} />
      ));
  }
}
