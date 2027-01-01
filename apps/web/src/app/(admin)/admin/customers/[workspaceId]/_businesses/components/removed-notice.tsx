/** @module 책임: 사업장을 삭제했다는 알림 한 줄을 그린다. 초점을 받아 읽힌다. */
import type { Ref } from 'react';

import { businessNumberText } from '@/app/(admin)/admin/_utils/operator-text';
import { cn } from '@/shared/lib/cn';

export function RemovedNotice({
  ref,
  number,
  className
}: {
  readonly ref: Ref<HTMLParagraphElement>;
  /** 삭제한 사업장의 번호다. 없으면 그리지 않는다. */
  readonly number: string | null;
  readonly className?: string;
}) {
  if (number === null) return null;
  return (
    // 붙박이 머리에 가리지 않는 자리까지 올라온다.
    <p
      ref={ref}
      role='status'
      tabIndex={-1}
      className={cn('scroll-mt-20 text-label text-ink-2 outline-none', className)}
    >
      {businessNumberText(number)} 사업장을 삭제했어요
    </p>
  );
}
