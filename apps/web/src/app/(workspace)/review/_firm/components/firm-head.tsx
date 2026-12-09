/**
 * @module 책임: 운영자가 업체 하나를 둘러보는 중일 때 제목 아래에 서는 머리 줄(업체 이름·사업자번호, 같은 번호로 투찰한 eaT 업체,
 * eatbid 값 종류별 공고 수)을 그린다(#403).
 */
import Link from 'next/link';

import { formatCount } from '@/shared/lib/number-format';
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
        <span className='text-ink-2'>둘러보기</span>
        <span className='flex items-baseline gap-2'>
          <span className='text-label text-ink-2'>학습 값</span>
          <b className='text-body font-bold tabular-nums'>{formatCount(head.learned)}</b>
        </span>
        <span className='flex items-baseline gap-2'>
          <span className='text-label text-ink-2'>계산식 값</span>
          <b className='text-body font-bold tabular-nums'>{formatCount(head.formula)}</b>
        </span>
      </p>
      {head.sameNumber.length === 0 ? null : (
        <div
          role='group'
          aria-label='같은 사업자번호의 eaT 업체'
          className='flex flex-wrap items-center gap-2'
        >
          <Badge variant='caution'>eaT 업체가 {head.sameNumber.length}곳</Badge>
          {head.sameNumber.map((firm) => (
            <Link
              key={firm.firmId}
              href={firm.href}
              aria-current={firm.current ? 'page' : undefined}
              className={cn(
                'pressable inline-flex min-h-10 flex-col justify-center rounded-control px-3.5 py-1 text-start',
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
