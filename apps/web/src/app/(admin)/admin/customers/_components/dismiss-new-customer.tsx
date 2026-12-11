/**
 * @module 책임: 새 고객 하나를 `새 고객에서 빼기`로 빼는 보조 단추, 그 자리에서 한 번 더 묻는 확인, 뺀 뒤 남는 `확인함 · 날짜`를 그린다(admin-area §5, #689).
 * 고객 화면 오른쪽 칸 아래와 고객 목록 줄이 같은 자리를 쓴다. 빼기는 되돌리는 길이 없고 아침 묶음 알림도 함께 끊으므로, 사업장 빼기(`same-number-cell`)처럼
 * 창 없이 같은 자리에서 `그대로 두기`를 먼저 두고 `빼기 확인`을 한 번 더 받는다.
 */
'use client';

import { Temporal } from '@eatbid/domain';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { LoadingButton } from '@/shared/ui/loading-button';

import { useDismissNewCustomer } from '../_hooks/use-dismiss-new-customer';
import { kstDateOf } from '@/app/(admin)/admin/_utils/pass-dates';
import { dateText } from '@/app/(admin)/admin/_utils/operator-text';

interface DismissNewCustomerProps {
  readonly workspaceId: string;
  readonly customerName: string;
  // 이미 뺐으면 그 시각이다. 화면이 그 사이 다시 읽기 전에도 누른 결과를 그 자리에 남긴다.
  readonly dismissedAt: string | null;
  readonly today: Temporal.PlainDate;
  // 뺀 뒤 부르는 쪽이 그 줄을 붙잡아 둔다(목록은 다시 읽으면 그 줄이 새 고객이 아니게 되어 이 자리를 그리지 않는다).
  readonly onDismissed?: (dismissedAt: string) => void;
  /** 다시 읽은 뒤 이 자리가 사라지면(새 고객만 거른 목록) 초점을 보낼 제목의 id다. */
  readonly fallbackFocusId?: string;
  /**
   * 확인 단추 둘을 위아래로 쌓고 처음 단추가 있던 쪽(왼쪽 `start`·오른쪽 `end`)에 맞춘다. `그대로 두기`가 처음 단추 자리를 이어받아야
   * 두 번 누름이 빼기가 되지 않는다. 옆으로 늘어놓으면 오른쪽 맞춤 자리에서는 `빼기 확인`이 그 자리에 오고, 좁은 표 칸은 넘친다.
   */
  readonly align: 'start' | 'end';
}

export function DismissNewCustomer({
  workspaceId,
  customerName,
  dismissedAt,
  today,
  onDismissed,
  fallbackFocusId,
  align
}: DismissNewCustomerProps) {
  const told = useRef<HTMLSpanElement>(null);
  // 뺀 뒤에 사라질 때만 초점을 옮긴다. 쪽 넘김·개발 모드의 다시 붙이기로 사라질 때까지 제목으로 끌어가지 않는다.
  const succeeded = useRef(false);
  const dismiss = useDismissNewCustomer(workspaceId, {
    onDismissed: (at) => {
      succeeded.current = true;
      onDismissed?.(at);
    }
  });
  // 거른 목록에서는 다시 읽은 뒤 이 줄이 통째로 사라져 초점이 body로 떨어진다. 사라진 뒤 초점이 갈 곳을 잃었으면 남는 제목으로 보낸다.
  // 다른 화면으로 옮겨 사라질 때는 그 id의 제목이 없어 아무것도 하지 않는다.
  useEffect(() => {
    if (fallbackFocusId === undefined) return;
    return () => {
      // 정리는 줄을 지우는 같은 commit 안에서 돈다. 지운 뒤의 초점을 보려고 commit이 끝난 다음 차례로 미룬다.
      queueMicrotask(() => {
        if (!succeeded.current) return;
        if (document.activeElement !== null && document.activeElement !== document.body) return;
        const heading = document.getElementById(fallbackFocusId);
        heading?.setAttribute('tabindex', '-1');
        heading?.focus();
      });
    };
  }, [fallbackFocusId]);
  const [asking, setAsking] = useState(false);
  // 확인 단계로 바뀌면 누른 단추가 사라진다. 초점은 안전한 쪽(그대로 두기)으로, 물러서면 처음 단추로 돌린다.
  const keep = useRef<HTMLButtonElement>(null);
  const start = useRef<HTMLButtonElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    (asking ? keep : start).current?.focus();
  }, [asking]);
  const ask = (next: boolean) => {
    moved.current = true;
    setAsking(next);
  };

  const result = dismiss.data;
  const answered = result !== undefined;
  // 단추가 글로 바뀌면 초점이 body로 떨어진다. 결과 글로 옮겨 읽는 프로그램이 이어서 읽게 한다.
  useEffect(() => {
    if (answered) told.current?.focus();
  }, [answered]);
  const shownAt =
    result?.kind === 'dismissed' && result.response.newCustomer.state === 'dismissed'
      ? result.response.newCustomer.dismissedAt
      : dismissedAt;

  if (shownAt !== null || result?.kind === 'not-new') {
    return (
      <span ref={told} tabIndex={-1} className='rounded-chip text-label text-ink-3 tabular-nums'>
        {shownAt === null
          ? '이미 새 고객에서 빠졌어요'
          : `확인함 · ${dateText(kstDateOf(Temporal.Instant.from(shownAt)), today)}`}
      </span>
    );
  }
  if (asking) {
    const closeOnEscape = (event: KeyboardEvent<HTMLButtonElement>) => {
      if (event.key === 'Escape' && !dismiss.isPending) ask(false);
    };
    // 그대로 두기를 위에 둔다 — 처음 단추와 같은 자리에 빼기 확인이 오면 두 번 누름 한 번으로 빠진다.
    return (
      <span
        role='group'
        aria-label={customerName}
        className={cn('flex flex-col gap-2', align === 'end' ? 'items-end' : 'items-start')}
      >
        <Button
          ref={keep}
          size='sm'
          variant='ghost'
          disabled={dismiss.isPending}
          onClick={() => ask(false)}
          onKeyDown={closeOnEscape}
        >
          그대로 두기
        </Button>
        <LoadingButton
          size='sm'
          variant='ghost'
          className='text-danger hover:text-danger'
          aria-label={`빼기 확인 — ${customerName}`}
          loading={dismiss.isPending}
          onClick={() => dismiss.mutate()}
          onKeyDown={closeOnEscape}
        >
          빼기 확인
        </LoadingButton>
      </span>
    );
  }
  return (
    <Button
      ref={start}
      variant='ghost'
      size='sm'
      className='text-ink-2'
      aria-label={`${customerName} 새 고객에서 빼기`}
      onClick={() => ask(true)}
    >
      새 고객에서 빼기
    </Button>
  );
}
