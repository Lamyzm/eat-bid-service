/**
 * @module 책임: 이용권이 없는 계정의 넣을 공고 위에 값이 가려진 까닭과 받는 곳을 차분한 한 줄로 그린다(#1150). 판정은 `readPassMissing`이 하고,
 * 이 줄은 막거나 재촉하지 않는다 — 지난 결과와 목록은 그대로 보이고 앞으로 넣을 값만 가려진다.
 */
import Link from 'next/link';

import { Icons } from '@/shared/ui/icons';

export function PassMissingLine() {
  return (
    <p
      data-slot='pass-missing'
      className='flex flex-wrap items-center gap-x-2 gap-y-1 pt-2 text-label text-ink-2'
    >
      <Icons.lock aria-hidden='true' className='size-4 shrink-0 text-ink-3' />
      <span>이용권이 있으면 넣을 공고에 값이 나와요.</span>
      <Link href='/account' className='font-semibold text-ink-1 underline underline-offset-4'>
        내 계정
      </Link>
    </p>
  );
}
