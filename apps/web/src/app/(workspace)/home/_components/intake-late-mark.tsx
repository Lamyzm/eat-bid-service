/** @module 책임: 수집이 늦을 때만 머리 줄에 서는 `수집 늦음` 표지와 어디까지 반영했는지를 그린다. 늦지 않았으면 자리를 차지하지 않는다. */
'use client';

import { Badge } from '@/shared/ui/badge';

import { useIntakeMarks } from '../_hooks/use-intake-marks';
import { lateReach } from '../_utils/intake-mark';

/** 휴대폰에서는 날짜와 함께 들어가지 않는다. 뒤에 오는 날짜가 `peer`로 비켜서고, 표지와 시각은 두 줄로 선다. */
export function IntakeLateMark() {
  const late = lateReach(useIntakeMarks());
  if (late === null) return null;
  return (
    <p
      data-slot='late-mark'
      className='peer flex min-w-0 items-center gap-2 text-table font-bold text-ink-1 tabular-nums max-sm:flex-col max-sm:items-start max-sm:gap-0 max-sm:text-label'
    >
      <Badge variant='caution'>수집 늦음</Badge>
      {late.reach === null ? null : <span className='max-w-full truncate'>{late.reach}</span>}
    </p>
  );
}
