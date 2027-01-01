/**
 * @module 책임: 자리 화면 맨 위의 띠와 그 뼈대를 그린다 — 이용 중인데 맡은 지역이 없는 고객의 이름이고, 누르면 그 고객을 고른 자리 화면이 열린다(#1600).
 * 그런 고객이 없거나 읽지 못했을 때도 같은 높이로 남는다. 띠가 생기거나 사라지면 아래 표가 밀린다.
 */
'use client';

import { customerStateCopy } from '@eatbid/state-words';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { useFocusHeadingAfterVanish } from '@/app/(admin)/admin/_hooks/use-focus-heading-after-vanish';
import { NO_AREA_CUSTOMERS_ROUTE, buildSeatRoute } from '@/routing/admin';
import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { stateActionLabel } from '@/shared/lib/state-action';
import { buttonVariants } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';
import { LoadingButton } from '@/shared/ui/loading-button';

import type { UnplacedState } from '../hooks/use-unplaced-customers';

const READ_FAILED = customerStateCopy('cell.read-failed', {
  subject: '맡은 지역이 없는 고객 목록'
}).title;
const RETRY_LABEL = stateActionLabel('cell.read-failed', 'retry');

interface UnplacedBandProps {
  readonly state: UnplacedState;
  /** 고르고 들어온 고객이거나 지금 옮겨 가는 고객이다. 이름이 띠에 있으면 고른 것으로 보인다. */
  readonly pickedId: string | null;
  readonly onPick: (workspaceId: string) => void;
  /** 다시 읽어 단추가 사라지면 초점을 받을 제목이다. */
  readonly headingId: string;
}

export function UnplacedBand({ state, pickedId, onPick, headingId }: UnplacedBandProps) {
  switch (state.kind) {
    case 'reading':
      return <UnplacedBandSkeleton />;
    case 'failed':
      return <FailedBand retrying={state.retrying} retry={state.retry} headingId={headingId} />;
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
          <p className='text-control font-bold text-caution tabular-nums @5xl/unplaced:shrink-0'>
            이용 중인데 맡은 지역이 없는 고객 {formatCount(state.total, '명')}
          </p>
          {/* 줄을 바꾸지 않는다. 이름 길이에 따라 띠가 높아지면 아래 표가 밀린다. 넘치면 옆으로 넘긴다. */}
          <ul
            aria-label='맡은 지역이 없는 고객'
            className='col-span-2 row-start-2 -m-1 flex min-w-0 gap-2 overflow-x-auto p-1 [scrollbar-width:none]'
          >
            {state.named.map((customer) => (
              <li key={customer.workspaceId} className='shrink-0'>
                <Link
                  href={buildSeatRoute({ workspaceId: customer.workspaceId })}
                  // 새 탭으로 열 때는 불리지 않는다. 이 탭에서 옮길 때만 새 고객이 올 때까지 표를 막으려고 가로챈다.
                  onNavigate={(event) => {
                    event.preventDefault();
                    onPick(customer.workspaceId);
                  }}
                  aria-current={customer.workspaceId === pickedId ? 'true' : undefined}
                  // 붙여 읽으면 `예시푸드가 맡은 지역`으로 들린다. 이름 뒤에서 끊는다.
                  aria-label={`${customer.name}, ${customer.no === null ? '' : `${customer.no}, `}맡은 지역 정하기`}
                  className={nameClass}
                >
                  <span className='max-w-28 truncate' title={customer.name}>
                    {customer.name}
                  </span>
                  {customer.no === null ? null : (
                    <span className='font-medium tabular-nums'>{customer.no}</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
          {/* 이름 줄 밖에 둔다. 좁은 폭에서 이름이 옆으로 넘쳐도 나머지가 있다는 것이 보인다. */}
          {state.restCount > 0 ? (
            <Link
              href={NO_AREA_CUSTOMERS_ROUTE}
              className={cn(
                buttonVariants({ variant: 'link', size: 'sm' }),
                'col-start-2 row-start-1 px-0'
              )}
            >
              {formatCount(state.restCount, '명')} 더 보기
            </Link>
          ) : null}
        </Band>
      );
  }
}

const nameClass = cn(
  buttonVariants({ variant: 'outline', size: 'sm' }),
  'bg-panel px-3 hover:bg-press aria-[current=true]:bg-brand aria-[current=true]:text-on-brand'
);

/** 한 명도 없다는 띠와 한눈에 달라 보이게 그림을 붙이고 글을 진하게 한다. */
function FailedBand({
  retrying,
  retry,
  headingId
}: {
  readonly retrying: boolean;
  readonly retry: () => void;
  readonly headingId: string;
}) {
  // 읽는 사이 표를 내려 보고 있으면 화면을 맨 위로 끌어올리지 않는다.
  const markRetried = useFocusHeadingAfterVanish(headingId, { preventScroll: true });
  return (
    <Band className='bg-panel'>
      <p
        role='alert'
        className='flex items-center gap-2 text-control font-semibold text-ink-1 @5xl/unplaced:shrink-0'
      >
        <Icons.alertCircle aria-hidden className='size-5 shrink-0 text-caution' />
        {READ_FAILED}
      </p>
      <LoadingButton
        variant='outline'
        size='sm'
        loading={retrying}
        loadingLabel='불러오는 중…'
        onClick={() => {
          markRetried();
          retry();
        }}
      >
        {RETRY_LABEL}
      </LoadingButton>
    </Band>
  );
}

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
    <div data-slot='unplaced-customers' className='@container/unplaced min-w-0'>
      <div
        className={cn(
          // 높이는 어느 상태에서나 같다. 글과 이름이 한 줄에 들지 않는 폭에서는 늘 두 줄이다.
          'grid h-26 grid-cols-[minmax(0,1fr)_auto] content-center items-center gap-2 rounded-summary px-5 @5xl/unplaced:flex @5xl/unplaced:h-15 @5xl/unplaced:gap-4',
          className
        )}
      >
        {children}
      </div>
    </div>
  );
}
