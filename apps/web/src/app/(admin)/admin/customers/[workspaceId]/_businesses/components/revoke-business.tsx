/**
 * @module 책임: 이 고객에서 사업장 하나를 빼는 단추와 그 자리에서 한 번 더 묻는 확인을 그린다(#473). 빼면 그 사업장은 값을 받지 못한다.
 */
'use client';

import type { KeyboardEvent } from 'react';

import { useConfirmStep } from '@/app/(admin)/admin/customers/[workspaceId]/_hooks/use-confirm-step';
import { Button } from '@/shared/ui/button';
import { LoadingButton } from '@/shared/ui/loading-button';

import { useRevokeBusiness } from '../hooks/use-revoke-business';

interface RevokeBusinessProps {
  readonly workspaceId: string;
  readonly registeredBusinessId: string;
  /** 읽는 프로그램이 어느 사업장의 단추인지 알게 단추 이름에 붙인다. */
  readonly businessLabel: string;
  /** 빼기에 성공하면 이 자리가 사라진다. 초점을 보낼 사업장 제목(`tabIndex=-1`)이다. */
  readonly headingId: string;
}

export function RevokeBusiness({
  workspaceId,
  registeredBusinessId,
  businessLabel,
  headingId
}: RevokeBusinessProps) {
  const { asking, ask, keepRef, startRef } = useConfirmStep();
  const revoke = useRevokeBusiness({ workspaceId, registeredBusinessId, headingId });

  if (!asking) {
    return (
      <Button
        ref={startRef}
        size='sm'
        variant='ghost'
        className='justify-self-center text-ink-2 underline underline-offset-4'
        aria-label={`사업장 빼기, ${businessLabel}`}
        onClick={() => ask(true)}
      >
        사업장 빼기
      </Button>
    );
  }
  // 묶음이 아니라 두 단추가 Escape를 받는다 — 묶음에 키 처리를 두면 상호작용 없는 요소가 키를 받는 꼴이 된다.
  const closeOnEscape = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'Escape' && !revoke.isPending && !revoke.isSuccess) ask(false);
  };
  return (
    // 처음 단추는 가운데에 있다. 두 단추가 양쪽으로 갈라져 두 번 누름의 둘째 누름이 빼기 확인에 닿지 않는다.
    <span role='group' aria-label={businessLabel} className='grid grid-cols-2 gap-10'>
      <Button
        ref={keepRef}
        size='sm'
        variant='outline'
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
        aria-label={`빼기 확인, ${businessLabel}`}
        disabled={revoke.isSuccess}
        loading={revoke.isPending}
        onClick={() => revoke.mutate()}
        onKeyDown={closeOnEscape}
      >
        빼기 확인
      </LoadingButton>
    </span>
  );
}
