/**
 * @module 책임: 수집이 늦을 때 날짜 자리에 서는 `수집 늦음` 표지와 어디까지 반영했는지의 모양을 정한다. 폭은 자리가 정하므로 여기서는 줄만 바꾼다 — 휴대폰과
 * 위 머리에서는 두 줄, 판 위 한 줄에서는 한 줄이다. 고르기만 들어가는 머리(1024~1279)에서는 표지만 남고 반영 시각은 읽기 도구가 읽는다.
 */
import { Badge } from '@/shared/ui/badge';

export function IntakeLateMark({ reach }: { readonly reach: string | null }) {
  return (
    <p
      data-slot='late-mark'
      className='group/late flex shrink-0 flex-col items-start text-label font-bold text-ink-1 tabular-nums sm:max-lg:flex-row sm:max-lg:items-center sm:max-lg:gap-2 sm:max-lg:text-table'
    >
      <Badge
        variant='caution'
        className='lg:max-xl:group-not-only/late:w-min lg:max-xl:group-not-only/late:px-1.5 lg:max-xl:group-not-only/late:text-center lg:max-xl:group-not-only/late:leading-4 lg:max-xl:group-not-only/late:whitespace-normal'
      >
        수집 늦음
      </Badge>
      {reach === null ? null : (
        <span className='whitespace-nowrap lg:max-xl:group-not-only/late:sr-only'>{reach}</span>
      )}
    </p>
  );
}
