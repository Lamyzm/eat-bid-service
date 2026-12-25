/** @module 책임: 공고 상세로 가서 사업장마다의 값을 정하는 `값 보기` 링크를 그린다. 표의 줄과 고른 공고 카드가 함께 쓴다. */
import Link from 'next/link';

import { openValueClass } from '@/entities/bid-value-cell/components/open-value-mark';
import { OPEN_FOR_VALUE } from '@/entities/bid-value-cell/utils/present-bid-value';
import { buildAuctionRoute } from '@/routing/auction';
import { cn } from '@/shared/lib/cn';

export function OpenValueLink({
  auctionId,
  school,
  tabIndex,
  className
}: {
  readonly auctionId: string;
  readonly school: string;
  readonly tabIndex?: number;
  readonly className?: string;
}) {
  return (
    <Link
      href={buildAuctionRoute({ auctionId })}
      data-slot='open-value'
      aria-label={`${OPEN_FOR_VALUE}, ${school}`}
      tabIndex={tabIndex}
      // 보이는 크기는 그대로 두고 누름 자리만 위아래로 넓힌다. 표에서는 줄을 덮은 단추보다 위에 선다.
      className={cn(openValueClass, 'relative z-1 after:absolute after:-inset-2', className)}
    >
      {OPEN_FOR_VALUE}
    </Link>
  );
}
