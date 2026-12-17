/**
 * @module 책임: 이 지역의 지금 열린 공고 판 — 마감 가까운 순 두 줄 목록(학교·품목 | 마감 / 넣을 사업장 | 값)과 넣을 공고 화면에서 이 지역만 보는
 * 링크 — 을 그린다.
 */
import { customerStateCopy } from '@eatbid/state-words';
import Link from 'next/link';

import { BidValueCell } from '@/entities/bid-value-cell/components/bid-value-cell';
import { OpenNoticeItem } from '@/entities/open-notice/components/open-notice-item';
import { buildWorkRoute } from '@/routing/work';
import { formatCount } from '@/shared/lib/number-format';
import { Card } from '@/shared/ui/card';

import type { OpenView } from '@/app/(workspace)/analysis/areas/[eligibilityAreaId]/_utils/present-mine';

const NOTE = 'py-2 text-table text-ink-3';

export function AreaOpenNotices({
  open,
  areaId
}: {
  readonly open: OpenView;
  readonly areaId: string;
}) {
  return (
    <Card variant='kit' className='gap-1 p-4'>
      <h3 className='flex items-baseline justify-between gap-2 text-label font-bold text-ink-1'>
        지금 열린 공고
        {open.kind === 'rows' ? (
          <span className='text-table font-medium text-ink-3'>{formatCount(open.total)}</span>
        ) : null}
      </h3>
      {open.kind === 'unread' ? (
        <p className={NOTE}>
          {customerStateCopy('cell.read-failed', { subject: '열린 공고' }).title}
        </p>
      ) : open.rows.length === 0 ? (
        <p className={NOTE}>지금 열린 공고가 없어요</p>
      ) : (
        <>
          <ul>
            {open.rows.map((row) => (
              <OpenNoticeItem
                key={row.notice.auctionId}
                notice={row.notice}
                value={
                  row.value === null ? (
                    <span className='text-ink-3'>–</span>
                  ) : (
                    <BidValueCell cell={row.value} />
                  )
                }
              />
            ))}
          </ul>
          <Link
            href={buildWorkRoute({ areaIds: [areaId] })}
            className='mt-1 inline-block text-table font-semibold text-brand-strong hover:underline'
          >
            넣을 공고에서 이 지역만 보기 ›
          </Link>
        </>
      )}
    </Card>
  );
}
