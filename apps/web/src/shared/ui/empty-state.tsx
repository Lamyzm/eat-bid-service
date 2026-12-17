/**
 * @module 책임: 빈 상태와 읽기 실패를 같은 꼴 두 크기(구역 안·화면 전체)로 공식 `Empty` 조각 위에 그린다. 읽기 실패는 상태 사전의
 * `block.read-failed` 한 모양이고, "다시 시도"는 누른 뒤 초점을 이 덩이의 제목으로 돌려 다시 불러온 결과를 화면 읽기 사용자도 같은
 * 자리에서 듣게 한다(#240·#880).
 */
'use client';

import { customerStateCopy } from '@eatbid/state-words';
import { useRouter } from 'next/navigation';
import { useRef, useTransition, type ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { stateActionLabel } from '@/shared/lib/state-action';
import { Button } from '@/shared/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/shared/ui/empty';

type Size = 'section' | 'page';

type EmptyStateProps = {
  readonly title: string;
  /** 제목 옆에 붙는 짧은 상태말이다. 없으면 자리도 만들지 않는다. */
  readonly status?: string;
  readonly description?: string;
  /** 조건 해제처럼 사용자가 할 수 있는 행동 하나다. */
  readonly action?: ReactNode;
  /** `section`은 판 안의 한 덩이, `page`는 화면에 이것 하나만 있을 때다. */
  readonly size?: Size;
  readonly role?: 'status' | 'alert';
  readonly titleRef?: React.Ref<HTMLDivElement>;
};

/**
 * 공식 `Empty`는 그림을 가운데 세우는 꼴이다. 블록 상태는 판 안 한 덩이라 글을 왼쪽에 붙이고 그림을 두지 않으며(상태 그림은 전체 화면
 * 열쇠만 가진다, `state-art.tsx`), 놓인 줄을 채우거나 늘리지 않는다 — 그래서 정렬·폭·늘림·간격·반경·글자를 여기서 덮는다. 공식의 점선 테두리는
 * 두께가 없어 보이지 않지만, 누가 `border`를 더해도 점선이 되지 않게 실선으로 되돌린다.
 */
const BLOCK_ROOT =
  'w-auto max-w-notice min-w-auto flex-initial items-stretch justify-start gap-2 rounded-panel border-solid bg-card text-start text-wrap';

/**
 * 문구는 화면이 넘긴다. 이 컴포넌트가 상태나 enum에서 문구를 되읽으면 같은 사실을 두 곳이 말하게 되고,
 * 화면마다 다른 사정(수집 전인지 조건 때문인지)을 한 문장으로 뭉갠다(apps/web AGENTS.md).
 */
export function EmptyState({
  title,
  status,
  description,
  action,
  size = 'section',
  role = 'status',
  titleRef
}: EmptyStateProps) {
  return (
    <Empty
      role={role}
      data-slot='empty-state'
      data-size={size}
      className={cn(BLOCK_ROOT, size === 'page' ? 'px-6 py-8' : 'p-5')}
    >
      <EmptyHeader className='max-w-none items-stretch'>
        <div className='flex flex-wrap items-baseline gap-2'>
          <EmptyTitle
            ref={titleRef}
            tabIndex={-1}
            className={cn(
              'font-bold tracking-normal outline-none',
              size === 'page' ? 'text-title' : 'text-body'
            )}
          >
            {title}
          </EmptyTitle>
          {status === undefined ? null : (
            <span className='text-label font-semibold text-muted-foreground'>{status}</span>
          )}
        </div>
        {description === undefined ? null : (
          <EmptyDescription className='text-body'>{description}</EmptyDescription>
        )}
      </EmptyHeader>
      {action === undefined ? null : (
        <EmptyContent className='mt-2 max-w-none items-start text-body text-wrap'>
          {action}
        </EmptyContent>
      )}
    </Empty>
  );
}

type ReadFailureProps = {
  /** 무엇을 못 불러왔는지다(`결과`, `명단`). 제목은 사전이 `{무엇}을 불러오지 못했어요`로 만든다. */
  readonly subject: string;
  /** 없으면 서버 화면을 다시 받는다(`router.refresh`). RSC가 그린 실패에는 다시 부를 query가 없어서다. */
  readonly onRetry?: () => void;
  readonly size?: Size;
};

const RETRY_LABEL = stateActionLabel('block.read-failed', 'retry');

/** 읽기 실패 한 덩이. 빈 상태와 같은 꼴이며 "다시 시도" 하나를 가진다. 설명 줄은 두지 않는다(state-words §1 결정 4). */
export function ReadFailure({ subject, onRetry, size = 'section' }: ReadFailureProps) {
  const titleRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const { title } = customerStateCopy('block.read-failed', { subject });
  return (
    <EmptyState
      role='alert'
      size={size}
      title={title}
      titleRef={titleRef}
      action={
        <Button
          variant='secondary'
          disabled={pending}
          onClick={() => {
            if (onRetry === undefined) startTransition(() => router.refresh());
            else onRetry();
            titleRef.current?.focus();
          }}
        >
          {RETRY_LABEL}
        </Button>
      }
    />
  );
}
