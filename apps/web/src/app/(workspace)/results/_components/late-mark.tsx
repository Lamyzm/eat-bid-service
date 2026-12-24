/** @module 책임: 개찰 결과 수집이 늦을 때만 `수집 늦음`과 결과를 어디까지 반영했는지를 보인다. 늦음 판정은 서버가 하고, 새 공고 수집의 늦음은 이 화면의 숫자와 상관없어 말하지 않는다. */
'use client';

import { Badge } from '@/shared/ui/badge';

import { useIntakeMarks } from '../_hooks/use-intake-marks';
import { lateReach } from '../_utils/intake';

export function LateMark() {
  const late = lateReach(useIntakeMarks());
  if (late === null) return null;
  return (
    <p
      data-slot='late-mark'
      className='flex shrink-0 items-center gap-x-2 text-label font-bold text-ink-1 tabular-nums max-sm:flex-col max-sm:items-end lg:mr-1 xl:mr-3'
    >
      <Badge
        variant='caution'
        className='lg:max-xl:w-min lg:max-xl:px-1 lg:max-xl:text-center lg:max-xl:leading-4 lg:max-xl:whitespace-normal'
      >
        수집 늦음
      </Badge>
      {late.reach === null ? null : (
        <span className='whitespace-nowrap lg:max-xl:sr-only'>{late.reach}</span>
      )}
    </p>
  );
}
