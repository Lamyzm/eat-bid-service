/**
 * @module 책임: 운영자가 업체 하나의 성적을 둘러보는 중일 때 제목 아래에 서는 머리 줄(업체 이름·사업자번호, 그 업체의 운영 화면으로 가는 링크,
 * 같은 번호로 투찰한 eaT 업체, '보여 주기' 단추)을 그린다(#403·#444). 업체에 보여 줄 때는 이름과 번호만 남는다 — 같은 번호의
 * 다른 업체와 `업체 홈` 링크는 운영 정보다. 링크 글자는 `업체 화면`이 아니라 `홈`으로 쓴다 — 옆의 `보여 주기`와 이어 읽으면 한 동작으로
 * 들리고(소리 내 읽기 리뷰), 국내 서비스는 한 대상의 전용 화면을 `수임처 홈`·`CRM홈`처럼 `홈`으로 부른다.
 */
import Link from 'next/link';

import { buildFirmRoute } from '@/routing/admin';
import { hiddenWhilePresenting, PresentButton } from '@/capabilities/operator-firm-review';
import { cn } from '@/shared/lib/cn';
import { Badge } from '@/shared/ui/badge';

import type { FirmHead } from '../utils/present-firm';

export function FirmHeadLine({ head }: { readonly head: FirmHead }) {
  return (
    <div data-slot='review-firm' className='grid gap-2'>
      <p className='flex flex-wrap items-baseline gap-x-3 gap-y-1 text-body'>
        <span className='font-bold'>{head.name}</span>
        {head.businessNumber === null ? null : (
          <span className='text-ink-2 tabular-nums'>{head.businessNumber}</span>
        )}
        <Link
          href={buildFirmRoute(head.firmId)}
          className={cn(
            'pressable rounded-control text-label font-semibold text-brand-strong outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50',
            hiddenWhilePresenting
          )}
        >
          업체 홈
        </Link>
        <span className='ms-auto'>
          <PresentButton />
        </span>
      </p>
      {head.sameNumberUnchecked ? (
        <p className={cn('text-label font-semibold text-caution', hiddenWhilePresenting)}>
          같은 번호 업체를 확인하지 못했어요.
        </p>
      ) : null}
      {head.sameNumber.length === 0 ? null : (
        <div
          role='group'
          aria-label='같은 사업자번호의 eaT 업체'
          className={cn('flex flex-wrap items-center gap-2', hiddenWhilePresenting)}
        >
          <Badge variant='destructive'>eaT 업체가 둘</Badge>
          {head.sameNumber.map((firm) => (
            <Link
              key={firm.firmId}
              href={firm.href}
              aria-current={firm.current ? 'page' : undefined}
              className={cn(
                'pressable inline-flex min-h-10 flex-col justify-center rounded-control px-3.5 py-1 text-start outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                firm.current ? 'bg-foreground text-card' : 'bg-card hover:bg-muted'
              )}
            >
              <span className='text-body font-bold whitespace-nowrap'>{firm.name}</span>
              {firm.latest === null ? null : (
                <span
                  className={cn(
                    'text-label whitespace-nowrap',
                    firm.current ? 'text-card/80' : 'text-ink-2'
                  )}
                >
                  {firm.latest}
                </span>
              )}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
