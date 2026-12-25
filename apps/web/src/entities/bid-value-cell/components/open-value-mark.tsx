/** @module 책임: 공고를 열면 값이 나온다는 표지 `값 보기`의 모양을 갖는다. 줄 전체가 링크인 목록은 표지를 그리고, 아닌 목록은 같은 모양의 링크를 만든다. */
import { cn } from '@/shared/lib/cn';
import { buttonVariants } from '@/shared/ui/button';

import { OPEN_FOR_VALUE } from '../utils/present-bid-value';

export const openValueClass = cn(
  buttonVariants({ variant: 'chip', size: 'chip' }),
  'bg-(--eb-tile-teal-picked) text-eatbid hover:bg-(--eb-tile-teal) focus-visible:outline-solid'
);

export function OpenValueMark() {
  return (
    // 칩은 글보다 높다. 글 한 줄 높이에 세워, 값이 나와도 줄 높이가 그대로이게 한다.
    <span className='inline-flex h-lh items-center'>
      <span data-slot='open-value' className={openValueClass}>
        {OPEN_FOR_VALUE}
      </span>
    </span>
  );
}
