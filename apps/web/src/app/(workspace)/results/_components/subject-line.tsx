/** @module 책임: 표의 학교 아래 줄에 품목과 참여 업체 수를 적는다. 품목이 여럿이면 품목만 줄이고 참여 업체 수는 늘 보인다. */
import type { ReactNode } from 'react';

import { formatCount } from '@/shared/lib/number-format';

export function SubjectLine({
  text,
  bidderCount,
  children
}: {
  readonly text: string;
  readonly bidderCount: number | null;
  /** 품목 앞에 서는 글이다. 좁은 표에서 접은 시각이 온다. */
  readonly children?: ReactNode;
}) {
  return (
    <span className='flex'>
      {children}
      <span className='truncate' title={text}>
        {text}
      </span>
      {bidderCount === null ? null : (
        <span className='shrink-0'>, {formatCount(bidderCount, '곳')}</span>
      )}
    </span>
  );
}
