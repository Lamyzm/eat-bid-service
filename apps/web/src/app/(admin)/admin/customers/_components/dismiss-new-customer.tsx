/**
 * @module 책임: 새 고객 하나를 `새 고객에서 빼기`로 빼는 보조 단추와, 뺀 뒤 그 자리에 남는 `확인함 · 날짜`를 그린다(admin-area §5, #689).
 * 고객 화면 오른쪽 칸 아래와 고객 목록 줄이 같은 자리를 쓴다. 확인 창은 두지 않는다 — 이용권을 발급하면 어차피 새 고객에서 빠지고,
 * 빼도 고객이 할 수 있는 일은 바뀌지 않는다.
 */
'use client';

import { Temporal } from '@eatbid/domain';
import { useEffect, useRef } from 'react';

import { LoadingButton } from '@/shared/ui/loading-button';

import { useDismissNewCustomer } from '../_hooks/use-dismiss-new-customer';
import { kstDateOf } from '../_utils/pass-dates';
import { dateText } from '../_utils/present-customer';

interface DismissNewCustomerProps {
  readonly workspaceId: string;
  readonly customerName: string;
  // 이미 뺐으면 그 시각이다. 화면이 그 사이 다시 읽기 전에도 누른 결과를 그 자리에 남긴다.
  readonly dismissedAt: string | null;
  readonly today: Temporal.PlainDate;
  // 뺀 뒤 부르는 쪽이 그 줄을 붙잡아 둔다(목록은 다시 읽으면 그 줄이 새 고객이 아니게 되어 이 자리를 그리지 않는다).
  readonly onDismissed?: (dismissedAt: string) => void;
}

export function DismissNewCustomer({
  workspaceId,
  customerName,
  dismissedAt,
  today,
  onDismissed
}: DismissNewCustomerProps) {
  const dismiss = useDismissNewCustomer(workspaceId, onDismissed);
  const result = dismiss.data;
  const shownAt =
    result?.kind === 'dismissed' && result.response.newCustomer.state === 'dismissed'
      ? result.response.newCustomer.dismissedAt
      : dismissedAt;
  // 누른 단추가 글로 바뀌면 초점이 body로 떨어진다. 결과 글 자리로 옮겨 읽는 프로그램이 이어서 읽게 한다.
  const told = useRef<HTMLSpanElement>(null);
  const answered = result !== undefined;
  useEffect(() => {
    if (answered) told.current?.focus();
  }, [answered]);

  let content;
  if (shownAt !== null) {
    content = <>확인함 · {dateText(kstDateOf(Temporal.Instant.from(shownAt)), today)}</>;
  } else if (result?.kind === 'not-new') {
    content = '새 고객이 아니에요';
  } else {
    content = (
      <LoadingButton
        variant='ghost'
        size='sm'
        className='text-ink-2'
        aria-label={`${customerName} 새 고객에서 빼기`}
        loading={dismiss.isPending}
        onClick={() => dismiss.mutate()}
      >
        새 고객에서 빼기
      </LoadingButton>
    );
  }
  // 상태 자리는 단추가 있을 때부터 있어야 바뀐 글을 읽어 준다.
  return (
    <span
      ref={told}
      role='status'
      tabIndex={-1}
      className='text-label text-ink-3 tabular-nums outline-none'
    >
      {content}
    </span>
  );
}
