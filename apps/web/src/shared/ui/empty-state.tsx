/**
 * @module 책임: 빈 상태·대기 상태와 읽기 실패를 공식 `Empty` 조각 위에 그린다. 그림이 없으면 판 안 왼쪽 정렬 덩이(구역 안·화면 전체)이고,
 * 그림(선 아이콘·3D 그림)을 받으면 재설계 시안의 가운데 덩이다(PDR-0035, #1177). 읽기 실패는 상태 사전의 `block.read-failed` 한 모양이고,
 * "다시 시도"는 누른 뒤 초점을 이 덩이의 제목으로 돌려 다시 불러온 결과를 화면 읽기 사용자도 같은 자리에서 듣게 한다(#240·#880).
 */
'use client';

import { customerStateCopy } from '@eatbid/state-words';
import { useRouter } from 'next/navigation';
import { useRef, useTransition, type ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { stateActionLabel } from '@/shared/lib/state-action';
import { Button } from '@/shared/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle
} from '@/shared/ui/empty';
import { Icons } from '@/shared/ui/icons';
import { FigureImage, type FigureArt } from '@/shared/ui/state-art';

/** `compact`는 그림 덩이를 작은 판(목록 판 한 칸) 안에 둘 때다 — 3D 그림이 96에서 64로 줄고, 그림 없는 덩이는 `section`과 같다. */
type Size = 'section' | 'compact' | 'page';

/**
 * 가운데 덩이의 그림이다. 결과·공고 상세의 빈 상태·대기 상태는 선 아이콘(Lucide 꼴 1.75), 홈은 3D 그림이다(인계 요약 §1 공통). 그림은
 * 꾸밈이라 대체 글을 비우고 제목이 뜻을 말한다.
 */
export type EmptyStateArt =
  | { readonly kind: 'icon'; readonly icon: keyof typeof Icons }
  | { readonly kind: 'figure'; readonly figure: FigureArt };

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
  /** 주면 가운데 덩이로 그린다. */
  readonly art?: EmptyStateArt;
  /**
   * `waiting`은 아직 오지 않은 것을 기다리는 대기 상태(명단 나오기 전·개찰 전)다. 점선 테두리로 빈 상태와 모양을 달리해, 없는 것이 아니라
   * 곧 올 것이라는 뜻을 글과 함께 전한다(시안 `.wait`).
   */
  readonly tone?: 'empty' | 'waiting';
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
  titleRef,
  art,
  tone = 'empty'
}: EmptyStateProps) {
  if (art !== undefined)
    return (
      <CenteredEmptyState
        art={art}
        tone={tone}
        size={size}
        role={role}
        title={title}
        status={status}
        description={description}
        action={action}
        titleRef={titleRef}
      />
    );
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

const FIGURE_SIZE = { section: 96, compact: 64, page: 96 } as const;
/** 기다림 덩이(시안 `.wait`)의 3D 그림은 덩이 크기와 상관없이 56이다 — 점선 안의 작은 알림이라 빈 상태보다 한 단 작다. */
const WAITING_FIGURE_SIZE = 56;

/** 가운데 덩이의 그림 자리다. 선 아이콘은 40(글자 4 색 선), 3D 그림은 덩이 크기를 따른다. */
function EmptyArt({
  art,
  size,
  waiting
}: {
  readonly art: EmptyStateArt;
  readonly size: Size;
  readonly waiting: boolean;
}) {
  if (art.kind === 'icon') {
    const Icon = Icons[art.icon];
    return <Icon aria-hidden className='size-10 stroke-ink-4' />;
  }
  return (
    <FigureImage figure={art.figure} size={waiting ? WAITING_FIGURE_SIZE : FIGURE_SIZE[size]} />
  );
}

/**
 * 시안 `.empt`·`.wait`: 그림·제목 16/700·설명이 가운데 한 줄로 서고 사이는 6이다. 대기 상태는 점선 테두리 안에 들고 설명이 한 단 작다.
 * 덩이는 놓인 판을 채우지 않고 내용 높이만 차지한다 — 같은 자리의 뼈대·목록과 높이를 맞추는 것은 놓는 판의 몫이다.
 */
function CenteredEmptyState({
  art,
  tone,
  size,
  role,
  title,
  status,
  description,
  action,
  titleRef
}: Required<Pick<EmptyStateProps, 'art' | 'tone' | 'size' | 'role' | 'title'>> &
  Pick<EmptyStateProps, 'status' | 'description' | 'action' | 'titleRef'>) {
  const waiting = tone === 'waiting';
  return (
    <Empty
      role={role}
      data-slot='empty-state'
      data-size={size}
      data-tone={tone}
      className={cn(
        'w-full flex-initial gap-1.5 rounded-panel',
        waiting ? 'border border-dashed border-line-2 px-4 py-6' : 'border-0 px-4 py-8'
      )}
    >
      <EmptyHeader className='max-w-notice gap-1.5'>
        <EmptyMedia className={cn('mb-0', art.kind === 'icon' && 'mb-1')}>
          <EmptyArt art={art} size={size} waiting={waiting} />
        </EmptyMedia>
        <EmptyTitle
          ref={titleRef}
          tabIndex={-1}
          className='text-subhead font-bold tracking-normal text-ink-1 outline-none'
        >
          {title}
          {status === undefined ? null : (
            <span className='ml-2 text-label font-semibold text-ink-3'>{status}</span>
          )}
        </EmptyTitle>
        {description === undefined ? null : (
          <EmptyDescription
            className={cn('text-pretty text-ink-3', waiting ? 'text-table' : 'text-label')}
          >
            {description}
          </EmptyDescription>
        )}
      </EmptyHeader>
      {action === undefined ? null : (
        <EmptyContent className='mt-2 text-label'>{action}</EmptyContent>
      )}
    </Empty>
  );
}

type ReadFailureProps = {
  /** 무엇을 못 불러왔는지다(`결과`, `명단`). 제목은 사전이 `{무엇}을 불러오지 못했어요`로 만든다. */
  readonly subject: string;
  /** 없으면 서버 화면을 다시 받는다(`router.refresh`). RSC가 그린 실패에는 다시 부를 query가 없어서다. */
  readonly onRetry?: () => void;
  /** `onRetry`로 다시 읽는 중이다. 누른 단추가 답이 올 때까지 잠긴다. */
  readonly retrying?: boolean;
  readonly size?: Size;
  /** 주면 빈 상태와 같은 가운데 덩이로 그린다(재설계 화면의 판 안 실패). */
  readonly art?: EmptyStateArt;
};

const RETRY_LABEL = stateActionLabel('block.read-failed', 'retry');

/** 읽기 실패 한 덩이. 빈 상태와 같은 꼴이며 "다시 시도" 하나를 가진다. 설명 줄은 두지 않는다(state-words §1 결정 4). */
export function ReadFailure({
  subject,
  onRetry,
  retrying = false,
  size = 'section',
  art
}: ReadFailureProps) {
  const titleRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const { title } = customerStateCopy('block.read-failed', { subject });
  return (
    <EmptyState
      role='alert'
      size={size}
      art={art}
      title={title}
      titleRef={titleRef}
      action={
        <Button
          variant='secondary'
          disabled={pending || retrying}
          // 저절로 다시 읽는 동안에도 기다리던 초점을 지킨다.
          focusableWhenDisabled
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
