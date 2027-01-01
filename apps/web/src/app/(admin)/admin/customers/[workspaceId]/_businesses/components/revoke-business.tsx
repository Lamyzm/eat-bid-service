/** @module 책임: 이 고객의 사업장 하나를 삭제하는 단추와 그 확인 창을 잇는다(#473, #1683). 삭제하면 그 사업장은 값을 받지 못한다. */
'use client';

import { useState } from 'react';

import type { OperatorCustomerBusiness } from '@/api/operator';
import { businessNumberText } from '@/app/(admin)/admin/_utils/operator-text';
import { BusinessDeleteConfirm } from '@/entities/business/components/business-delete-confirm';
import { dropHeldEnter } from '@/shared/lib/use-click-guard';
import { Button } from '@/shared/ui/button';

import { useRevokeBusiness } from '../hooks/use-revoke-business';

interface RevokeBusinessProps {
  readonly workspaceId: string;
  readonly business: Pick<
    OperatorCustomerBusiness,
    'registeredBusinessId' | 'label' | 'businessNumber'
  >;
  /** 삭제하면 이 자리가 사라지므로 알림과 초점은 사업장 목록이 맡는다. */
  readonly onRemoved: (businessNumber: string) => void;
}

export function RevokeBusiness({
  workspaceId,
  business: { registeredBusinessId, label, businessNumber },
  onRemoved
}: RevokeBusinessProps) {
  const [isAsking, setAsking] = useState(false);
  const close = () => setAsking(false);
  const revoke = useRevokeBusiness({
    workspaceId,
    registeredBusinessId,
    closeConfirm: close,
    onRemoved: () => onRemoved(businessNumber)
  });
  const number = businessNumberText(businessNumber);
  return (
    <>
      <Button
        size='sm'
        variant='ghost'
        className='justify-self-center text-ink-2 underline underline-offset-4'
        aria-label={`사업장 삭제, ${label ?? number}`}
        aria-haspopup='dialog'
        // 삭제한 뒤 화면을 새로 읽어 이 자리가 사라질 때까지 다시 누르지 못하게 한다.
        disabled={revoke.isPending || revoke.isSuccess}
        onClick={() => {
          // 닫을 때 지우면 창이 사라지는 동안 실패 글이 먼저 없어진다.
          revoke.reset();
          setAsking(true);
        }}
        onKeyDown={dropHeldEnter}
      >
        사업장 삭제
      </Button>
      <BusinessDeleteConfirm
        open={isAsking}
        name={label ?? '사업장'}
        number={number}
        pending={revoke.isPending}
        failed={revoke.isError}
        onDelete={() => revoke.mutate()}
        onClose={close}
      />
    </>
  );
}
