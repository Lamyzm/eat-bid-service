/** @module 책임: 기다리는 공고의 학교 아래에 서는 한 줄 — 품목이나 공고 제목, 참여 업체 수 — 을 그린다. 참여 수를 아직 못 봤으면 뺀다. */
import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';

import { SubjectText } from '@/app/(workspace)/home/_components/subject-text';
import type { WaitingNotice } from '@/app/(workspace)/home/_utils/notices';

export function WaitingDetail({
  notice: { subject, bidderCount },
  className
}: {
  readonly notice: WaitingNotice;
  /** 품목 줄의 꺾임이다. 공고 제목은 길어 늘 한 줄로 줄인다. */
  readonly className: string;
}) {
  const bidders = bidderCount === null ? '' : `, ${formatCount(bidderCount, '곳')} 참여`;
  if (subject.kind !== 'title')
    return (
      <span className={cn('text-label font-medium text-ink-3', className)}>
        {subject.text}
        {bidders}
      </span>
    );
  return (
    <span className='flex min-w-0 text-label font-medium text-ink-3'>
      <SubjectText subject={subject} />
      <span className='shrink-0'>{bidders}</span>
    </span>
  );
}
