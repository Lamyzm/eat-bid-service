/** @module 책임: 업체 이름 옆의 전화번호 표시를 그린다. 이름 마지막 글자 뒤에 붙고, 없는 업체도 같은 너비를 비워 두어 이름의 줄 바꿈이 같다(#1735). */
import { Icons } from '@/shared/ui/icons';

export function PhoneMark({ has }: { readonly has: boolean }) {
  return (
    <span className='relative ml-1 inline-block size-3.5 align-middle'>
      {has ? (
        <>
          <Icons.phone aria-hidden className='block size-3.5 text-ink-3' />
          <span className='sr-only'>전화번호 있음</span>
        </>
      ) : null}
    </span>
  );
}
