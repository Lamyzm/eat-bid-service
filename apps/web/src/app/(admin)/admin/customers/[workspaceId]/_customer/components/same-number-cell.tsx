/**
 * @module 책임: 사업장 줄에서 같은 사업자번호를 가진 다른 고객을 보이고, 이 고객에서 그 사업장을 빼는 조치를 맡는다(#473).
 * 같은 번호는 값을 막지 않으므로 운영자가 보고 고르는 자리다 — 다른 고객 쪽 조치(빼기·해지)는 그 고객 화면에서 한다.
 */
'use client';

import Link from 'next/link';
import type { KeyboardEvent } from 'react';

import { buildCustomerRoute } from '@/routing/admin';
import { Button } from '@/shared/ui/button';
import { LoadingButton } from '@/shared/ui/loading-button';
import { ToneTag } from '@/shared/ui/tone-tag';

import { useConfirmStep } from '@/app/(admin)/admin/customers/_hooks/use-confirm-step';
import { useRevokeBusiness } from '../hooks/use-revoke-business';

interface SameNumberCellProps {
  readonly workspaceId: string;
  readonly registeredBusinessId: string;
  /** 읽는 프로그램이 어느 사업장의 단추인지 알게 단추 이름에 붙인다. 표의 줄마다 같은 단추가 되풀이된다. */
  readonly businessLabel: string;
  /** 빼기에 성공하면 이 줄이 사라진다. 초점이 body로 떨어지지 않게 표 제목(`tabIndex=-1`)으로 보낸다. */
  readonly headingId: string;
  readonly sameNumberWorkspaceIds: readonly string[];
}

export function SameNumberCell({
  workspaceId,
  registeredBusinessId,
  businessLabel,
  headingId,
  sameNumberWorkspaceIds
}: SameNumberCellProps) {
  const { asking, ask, keepRef, startRef } = useConfirmStep();
  const revoke = useRevokeBusiness({ workspaceId, registeredBusinessId, headingId });

  if (sameNumberWorkspaceIds.length === 0) return null;
  // 묶음이 아니라 두 단추가 Escape를 받는다 — 묶음(span)에 키 처리를 두면 상호작용 없는 요소가 키를 받는 꼴이 된다.
  const closeOnEscape = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'Escape' && !revoke.isPending && !revoke.isSuccess) ask(false);
  };

  return (
    <span className='inline-flex flex-wrap items-center gap-1.5'>
      <ToneTag tone='caution'>같은 사업자번호</ToneTag>
      {sameNumberWorkspaceIds.map((other) => (
        <Link
          key={other}
          href={buildCustomerRoute(other)}
          className='text-label font-semibold text-brand-strong hover:underline'
        >
          고객 {other}
        </Link>
      ))}
      {asking ? (
        // 그대로 두기를 앞에 둔다 — 처음 단추와 같은 자리에 빼기가 오면 두 번 누름 한 번으로 빠진다.
        // 두 단추가 한 줄이면 확인 단계에서만 지금 칸이 넓어져 표가 판을 넘으므로, 칸이 모자라면 아래 줄로 내린다(#1176).
        <span
          role='group'
          aria-label={businessLabel}
          className='inline-flex flex-wrap items-center gap-1'
        >
          <Button
            ref={keepRef}
            size='sm'
            variant='ghost'
            disabled={revoke.isPending || revoke.isSuccess}
            onClick={() => ask(false)}
            onKeyDown={closeOnEscape}
          >
            그대로 두기
          </Button>
          <LoadingButton
            size='sm'
            variant='ghost'
            className='text-danger hover:text-danger'
            aria-label={`빼기 확인 — ${businessLabel}`}
            disabled={revoke.isSuccess}
            loading={revoke.isPending}
            onClick={() => revoke.mutate()}
            onKeyDown={closeOnEscape}
          >
            빼기 확인
          </LoadingButton>
        </span>
      ) : (
        <Button
          ref={startRef}
          size='sm'
          variant='ghost'
          className='text-ink-3'
          aria-label={`이 고객에서 빼기 — ${businessLabel}`}
          onClick={() => ask(true)}
        >
          이 고객에서 빼기
        </Button>
      )}
    </span>
  );
}
