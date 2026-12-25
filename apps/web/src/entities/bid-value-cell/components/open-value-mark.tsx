/** @module 책임: 공고를 열면 값이 나온다는 표지 `값 보기`의 모양을 갖는다. 줄 전체가 링크인 목록은 표지를 그리고, 아닌 목록은 같은 모양의 링크를 만든다. */
import { cn } from '@/shared/lib/cn';
import { buttonVariants } from '@/shared/ui/button';

import { OPEN_FOR_VALUE } from '../utils/present-bid-value';

export const openValueClass = cn(
  buttonVariants({ variant: 'chip' }),
  'bg-(--eb-tile-teal-picked) text-eatbid hover:bg-(--eb-tile-teal-picked)'
);

export function OpenValueMark() {
  return (
    <span data-slot='open-value' className={openValueClass}>
      {OPEN_FOR_VALUE}
    </span>
  );
}
