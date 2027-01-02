/**
 * @module 책임: 이용권이 없는 계정의 넣을 공고 위에 값이 가려진 까닭과 이용권을 볼 곳을 한 줄 띠로 그린다(#1150). 판정은 `readPassMissing`이 하고, 지난 결과와
 * 목록은 그대로 보이므로 막거나 재촉하지 않는다.
 */
import Link from 'next/link';

import { cn } from '@/shared/lib/cn';
import { buttonVariants } from '@/shared/ui/button';

export function PassMissingLine() {
  return (
    <div
      data-slot='pass-missing'
      className='flex w-full items-center justify-between gap-3 rounded-control bg-brand-weak py-1.5 pr-2 pl-4 max-lg:gap-1.5 max-lg:pl-3 max-lg:tracking-tight text-label font-semibold text-ink-1 lg:text-body'
    >
      <p>이용권이 있으면 eatbid 추천을 볼 수 있어요</p>
      <Link
        href='/account'
        className={cn(
          buttonVariants(),
          'h-8 rounded-chip px-3.5 text-label max-lg:h-11 max-lg:px-2.5'
        )}
      >
        이용권 보기
      </Link>
    </div>
  );
}
