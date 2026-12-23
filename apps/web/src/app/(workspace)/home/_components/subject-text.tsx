/** @module 책임: 학교 이름 옆이나 아래에 서는 품목·공고 제목을 한 줄로 그린다. 자리가 모자라면 줄이고, 짚으면 전체가 보인다. 학교 이름과 한 줄에 서는 자리는 `flex-1`을 주어 남은 폭만 쓰게 한다. */
import { cn } from '@/shared/lib/cn';

import type { NoticeSubject } from '../_utils/notice-subject';

export function SubjectText({
  subject,
  className
}: {
  readonly subject: NoticeSubject;
  readonly className?: string;
}) {
  return (
    <span title={subject.full} className={cn('min-w-0 truncate font-medium text-ink-3', className)}>
      {subject.text}
    </span>
  );
}
