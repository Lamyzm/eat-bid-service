/** @module 책임: 사업장별 표와 사업장 하나의 목록에서 학교 이름을 공고 상세로 가는 링크로 그린다. 보던 사업장을 함께 넘긴다. */
import Link from 'next/link';

import { buildAuctionRoute } from '@/routing/auction';

export function SchoolLink({
  auctionId,
  school,
  businessIds
}: {
  readonly auctionId: string;
  readonly school: string;
  /** 상세가 이 사업장을 고른 채로 열린다. 비면 등록한 사업장 모두다. */
  readonly businessIds: readonly string[];
}) {
  return (
    <Link
      href={buildAuctionRoute({ auctionId, businessIds })}
      // 수백 줄이 선다. 보이는 줄마다 상세를 미리 받지 않는다.
      prefetch={false}
      data-slot='school-link'
      title={school}
      className='truncate underline-offset-4 hover:text-brand-strong hover:underline focus-visible:outline-2 focus-visible:outline-brand focus-visible:outline-solid'
    >
      {school}
    </Link>
  );
}
