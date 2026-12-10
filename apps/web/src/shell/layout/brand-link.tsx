/** @module 책임: 위 머리의 로고(색 네모와 eatbid 글자)를 업무 셸과 공개 셸이 같은 모양으로 쓰도록 한 곳에 둔다. */
import Link from 'next/link';

export function BrandLink() {
  return (
    <Link
      href='/'
      aria-label='eatbid 처음으로'
      className='pressable flex shrink-0 items-center gap-2 text-title font-extrabold tracking-tight text-ink-1'
    >
      <span aria-hidden className='size-6.5 rounded-chip bg-brand' />
      eatbid
    </Link>
  );
}
