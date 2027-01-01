/** @module 책임: 고른 공고 카드의 제목 — 학교 이름과 공고 상세로 가는 링크 — 를 그린다. 옆 카드와 휴대폰의 아래 판이 함께 쓴다. */
import Link from 'next/link';

import type { OpenAuction } from '@/api/auctions';
import { buildAuctionRoute } from '@/routing/auction';
import { Icons } from '@/shared/ui/icons';

import { schoolOf } from '@/app/(workspace)/work/_utils/present-notices';

/** 홈의 공고 이름(`NoticeName`)은 좁은 줄에 서서 이름을 자른다. 여기서는 고른 공고의 제목이라 긴 이름도 줄을 바꿔 다 보인다. */
export function NoticeTitle({
  notice,
  businessId
}: {
  readonly notice: OpenAuction;
  /** 카드에 값이 크게 선 사업장이다. 상세도 그 사업장을 고른 채로 열린다. */
  readonly businessId: string | null;
}) {
  return (
    <Link
      href={buildAuctionRoute({
        auctionId: notice.auctionAttemptId,
        businessIds: businessId === null ? [] : [businessId]
      })}
      data-slot='notice-heading'
      // 글줄은 그대로 두고 누름 자리만 위아래로 넓힌다. 손가락으로 누르는 좁은 창에서는 44px이 넘는다.
      className='relative inline-flex max-w-full min-w-0 items-center gap-0.5 rounded-focus underline-offset-4 after:absolute after:-inset-x-1 after:-inset-y-1.5 max-lg:after:-inset-y-2.5 hover:underline focus-visible:outline-2 focus-visible:outline-tile-ink focus-visible:outline-solid'
    >
      <span className='min-w-0'>{schoolOf(notice)}</span>
      <Icons.chevronRight aria-hidden className='size-5 shrink-0 text-tile-sub' />
    </Link>
  );
}
