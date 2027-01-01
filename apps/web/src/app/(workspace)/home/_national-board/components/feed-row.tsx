/**
 * @module 책임: 소식 목록의 한 줄 — 새 공고와 결과가 함께 쓰는 틀, 그리고 갈래마다 다른 값과 끝 글 — 을 그린다. 줄 어디를 눌러도 공고 상세로 간다. 업체 이름은
 * 따로 눌린다.
 */
import Link from 'next/link';
import type { ReactNode } from 'react';

import type { IntakeFeedInput, IntakeFeedNoticeRow, IntakeFeedResultRow } from '@/api/intake';
import type { AuctionRoute } from '@/routing/auction';

import { FirmName } from '@/app/(workspace)/home/_components/firm-name';
import { noticeSubject } from '@/app/(workspace)/home/_utils/notice-subject';
import {
  awardedText,
  baseAmountText,
  closingText,
  entrantsText,
  pastOpeningText,
  rowRegion
} from '../utils/present-feed';

export function NoticeRow({
  row,
  href,
  asked,
  today
}: {
  readonly row: IntakeFeedNoticeRow;
  readonly href: AuctionRoute;
  readonly asked: IntakeFeedInput;
  readonly today: string;
}) {
  return (
    <FeedRow
      row={row}
      href={href}
      asked={asked}
      value={baseAmountText(row)}
      aside={closingText(row, today)}
    />
  );
}

export function ResultRow({
  row,
  href,
  asked,
  listedDay
}: {
  readonly row: IntakeFeedResultRow;
  readonly href: AuctionRoute;
  readonly asked: IntakeFeedInput;
  /** 목록의 날이다. */
  readonly listedDay: string;
}) {
  return (
    <FeedRow
      row={row}
      href={href}
      asked={asked}
      value={<span className='text-caution'>{awardedText(row)}</span>}
      facts={[entrantsText(row), pastOpeningText(row, listedDay)]}
      aside={
        row.winner === null ? (
          '낙찰 업체 모름'
        ) : (
          <FirmName supplierPartyId={row.winner.supplierPartyId} name={row.winner.label} />
        )
      }
    />
  );
}

function FeedRow({
  row: { organization, title, itemLabel, region },
  href,
  asked,
  value,
  facts = [],
  aside
}: {
  readonly row: IntakeFeedNoticeRow | IntakeFeedResultRow;
  /** 이 공고의 상세 주소다. */
  readonly href: AuctionRoute;
  /** 이 목록에 걸린 조건이다. 이미 고른 지역은 줄마다 되풀이하지 않는다. */
  readonly asked: IntakeFeedInput;
  readonly value: ReactNode;
  /** 지역과 품목 뒤에 잇는 글이다. 모르는 것은 null이다. */
  readonly facts?: readonly (string | null)[];
  readonly aside: ReactNode;
}) {
  const school = organization?.label ?? null;
  const subject = noticeSubject({ organization: school, itemLabel, title });
  const details = [
    rowRegion(region, asked),
    subject.kind === 'title' ? null : subject.text,
    ...facts
  ].filter((detail) => detail !== null);
  return (
    <>
      <div className='flex items-baseline justify-between gap-3 text-subhead font-bold tracking-tight'>
        <Link
          href={href}
          className='line-clamp-2 min-w-0 rounded-focus break-keep after:absolute after:inset-0 after:rounded-nav focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand focus-visible:after:outline-solid'
        >
          {school ?? '기관 이름 모름'}
        </Link>
        <span className='shrink-0 tabular-nums'>{value}</span>
      </div>
      {subject.kind === 'title' ? (
        <p className='mt-0.5 line-clamp-2 text-control break-keep text-ink-1'>{subject.text}</p>
      ) : null}
      <div className='mt-0.5 flex items-baseline justify-between gap-3 text-label text-ink-3'>
        <p className='flex min-w-0 flex-wrap gap-x-2.5 tabular-nums'>
          {details.map((detail, index) => (
            <span key={index} className='max-w-full truncate'>
              {detail}
            </span>
          ))}
        </p>
        <div className='flex max-w-[46%] min-w-0 shrink-0 whitespace-nowrap tabular-nums'>
          {aside}
        </div>
      </div>
    </>
  );
}
