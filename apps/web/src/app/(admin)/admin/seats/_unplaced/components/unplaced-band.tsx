/**
 * @module 책임: 자리 화면 맨 위의 띠와 그 뼈대를 그린다 — 이용 중인데 맡은 지역이 없는 고객의 이름이고, 누르면 그 고객을 고른 자리 화면이 열린다(#1600).
 * 그런 고객이 없거나 읽지 못했을 때도 같은 높이로 남는다. 띠가 생기거나 사라지면 아래 표가 밀린다.
 */
import { customerStateCopy } from '@eatbid/state-words';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { NO_AREA_CUSTOMERS_ROUTE, buildSeatRoute } from '@/routing/admin';
import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { stateActionLabel } from '@/shared/lib/state-action';
import { buttonVariants } from '@/shared/ui/button';
import { LoadingButton } from '@/shared/ui/loading-button';

import type { UnplacedState } from '../hooks/use-unplaced-customers';

const READ_FAILED = customerStateCopy('cell.read-failed', {
  subject: '맡은 지역이 없는 고객 목록'
}).title;
const RETRY_LABEL = stateActionLabel('cell.read-failed', 'retry');

interface UnplacedBandProps {
  readonly state: UnplacedState;
  /** 지금 고르고 들어온 고객이다. 이름이 띠에 있으면 고른 것으로 보인다. */
  readonly pickedId: string | null;
}

export function UnplacedBand({ state, pickedId }: UnplacedBandProps) {
  switch (state.kind) {
    case 'reading':
      return <UnplacedBandSkeleton />;
    case 'failed':
      return (
        <Band className='bg-panel'>
          <p role='alert' className='text-control text-ink-2'>
            {READ_FAILED}
          </p>
          <div>
            <LoadingButton
              variant='outline'
              size='sm'
              loading={state.retrying}
              loadingLabel='불러오는 중…'
              onClick={state.retry}
            >
              {RETRY_LABEL}
            </LoadingButton>
          </div>
        </Band>
      );
    case 'read':
      if (state.total === 0) {
        return (
          <Band className='bg-panel'>
            <p className='text-control text-ink-2'>이용 중인 고객은 모두 맡은 지역이 있어요</p>
          </Band>
        );
      }
      return (
        <Band className='bg-caution-weak'>
          <p className='shrink-0 text-control font-bold text-caution tabular-nums'>
            이용 중인데 맡은 지역이 없는 고객 {formatCount(state.total, '명')}
          </p>
          {/* 줄을 바꾸지 않는다. 이름 길이에 따라 띠가 높아지면 아래 표가 밀린다. 넘치면 옆으로 넘긴다. */}
          <ul
            aria-label='맡은 지역이 없는 고객'
            className='-m-1 flex min-w-0 gap-2 overflow-x-auto p-1 [scrollbar-width:none]'
          >
            {state.named.map((customer) => (
              <li key={customer.workspaceId} className='shrink-0'>
                <Link
                  href={buildSeatRoute({ workspaceId: customer.workspaceId })}
                  aria-current={customer.workspaceId === pickedId ? 'true' : undefined}
                  // 붙여 읽으면 `예시푸드가 맡은 지역`으로 들린다. 이름 뒤에서 끊는다.
                  aria-label={`${customer.name}, ${customer.no === null ? '' : `${customer.no}, `}맡은 지역 정하기`}
                  className={nameClass}
                >
                  <span className='max-w-30 truncate'>{customer.name}</span>
                  {customer.no === null ? null : (
                    <span className='font-medium tabular-nums'>{customer.no}</span>
                  )}
                </Link>
              </li>
            ))}
            {state.restCount > 0 ? (
              <li className='shrink-0'>
                <Link
                  href={NO_AREA_CUSTOMERS_ROUTE}
                  className={cn(buttonVariants({ variant: 'link', size: 'sm' }), 'px-2')}
                >
                  {formatCount(state.restCount, '명')} 더 보기
                </Link>
              </li>
            ) : null}
          </ul>
        </Band>
      );
  }
}

const nameClass = cn(
  buttonVariants({ variant: 'outline', size: 'sm' }),
  'bg-panel hover:bg-press aria-[current=true]:bg-brand aria-[current=true]:text-on-brand'
);

export function UnplacedBandSkeleton() {
  return <Band className='bg-panel' />;
}

function Band({
  className,
  children
}: {
  readonly className: string;
  readonly children?: ReactNode;
}) {
  return (
    <div
      data-slot='unplaced-customers'
      className={cn(
        // 높이는 어느 상태에서나 같다. 좁은 폭에서는 글과 이름이 두 줄이다.
        'flex h-26 flex-col justify-center gap-2 rounded-summary px-5 xl:h-15 xl:flex-row xl:items-center xl:justify-start xl:gap-4',
        className
      )}
    >
      {children}
    </div>
  );
}
