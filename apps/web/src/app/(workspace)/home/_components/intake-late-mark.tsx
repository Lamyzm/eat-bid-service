/**
 * @module 책임: 수집이 늦을 때 머리에 서는 `수집 늦음` 표지와 어디까지 반영했는지의 모양을 정한다. 한 줄이고, 휴대폰에서만 두 줄이다. 머리가 좁은
 * 창(1024~1279)에서는 표지만 남고 반영 시각은 읽기 도구가 읽는다.
 */
import { Badge } from '@/shared/ui/badge';

export function IntakeLateMark({ reach }: { readonly reach: string | null }) {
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
      {reach === null ? null : <span className='whitespace-nowrap lg:max-xl:sr-only'>{reach}</span>}
    </p>
  );
}
