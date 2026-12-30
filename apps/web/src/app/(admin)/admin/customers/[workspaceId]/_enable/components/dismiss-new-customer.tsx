/**
 * @module 책임: 새 고객 하나를 `새 고객에서 빼기`로 빼는 보조 단추, 그 자리에서 한 번 더 묻는 확인, 뺀 뒤 남는 `확인함 · 날짜`를 그린다(admin-area §5, #689).
 * 빼기는 되돌리는 길이 없고 아침 묶음 알림도 함께 끊으므로, 사업장 빼기(`revoke-business`)처럼
 * 창 없이 같은 자리에서 `그대로 두기`를 먼저 두고 `빼기 확인`을 한 번 더 받는다.
 */
'use client';

import type { Temporal } from '@eatbid/domain';
import { useEffect, useRef, type KeyboardEvent } from 'react';

import { useConfirmStep } from '@/app/(admin)/admin/customers/[workspaceId]/_hooks/use-confirm-step';
import { Button } from '@/shared/ui/button';
import { LoadingButton } from '@/shared/ui/loading-button';

import { useDismissNewCustomer } from '../hooks/use-dismiss-new-customer';
import { dismissNoteOf, dismissNoteText, type DismissNote } from '../utils/dismiss-note';

interface DismissNewCustomerProps {
  readonly workspaceId: string;
  readonly customerName: string;
  // 이미 뺐으면 그 시각이다. 화면이 그 사이 다시 읽기 전에도 누른 결과를 그 자리에 남긴다.
  readonly dismissedAt: string | null;
  readonly today: Temporal.PlainDate;
}

export function DismissNewCustomer({
  workspaceId,
  customerName,
  dismissedAt,
  today
}: DismissNewCustomerProps) {
  const dismiss = useDismissNewCustomer(workspaceId);
  const { asking, ask, keepRef, startRef } = useConfirmStep();

  const note = dismissNoteOf(dismiss.data, dismissedAt);
  if (note !== null) {
    return <DismissNoteText note={note} today={today} answered={dismiss.data !== undefined} />;
  }
  if (asking) {
    const closeOnEscape = (event: KeyboardEvent<HTMLButtonElement>) => {
      if (event.key === 'Escape' && !dismiss.isPending) ask(false);
    };
    // 처음 단추는 가운데에 있다. 두 단추가 양쪽으로 갈라져 두 번 누름의 둘째 누름이 빼기 확인에 닿지 않는다.
    return (
      <span role='group' aria-label={customerName} className='grid w-full grid-cols-2 gap-10'>
        <Button
          ref={keepRef}
          size='sm'
          variant='outline'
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
      ref={startRef}
      variant='ghost'
      size='sm'
      className='text-ink-2 underline underline-offset-4'
      aria-label={`${customerName} 새 고객에서 빼기`}
      onClick={() => ask(true)}
    >
      새 고객에서 빼기
    </Button>
  );
}

function DismissNoteText({
  note,
  today,
  answered
}: {
  readonly note: DismissNote;
  readonly today: Temporal.PlainDate;
  /** 방금 누른 답으로 단추가 글로 바뀌었는지다. 그러면 초점이 body로 떨어지므로 이 글로 옮겨 읽는 프로그램이 이어서 읽게 한다. */
  readonly answered: boolean;
}) {
  const told = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (answered) told.current?.focus();
  }, [answered]);
  return (
    <span ref={told} tabIndex={-1} className='rounded-chip text-label text-ink-3 tabular-nums'>
      {dismissNoteText(note, today)}
    </span>
  );
}
