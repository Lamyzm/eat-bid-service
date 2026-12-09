/**
 * @module 책임: 사업장 줄에서 같은 사업자번호를 가진 다른 고객을 보이고, 이 고객에서 그 사업장을 빼는 조치를 맡는다(#473).
 * 같은 번호는 값을 막지 않으므로 운영자가 보고 고르는 자리다 — 다른 고객 쪽 조치(빼기·해지)는 그 고객 화면에서 한다.
 */
'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { operatorQueryKeys, revokeOperatorCustomerBusiness } from '@/api/operator';
import { buildCustomerRoute } from '@/routing/admin';
import { Button } from '@/shared/ui/button';
import { LoadingButton } from '@/shared/ui/loading-button';
import { notifyFailure } from '@/shared/ui/notify';

import { ToneTag } from '@/app/(admin)/admin/customers/_components/tone-tag';

interface SameNumberCellProps {
  readonly workspaceId: string;
  readonly registeredBusinessId: string;
  readonly sameNumberWorkspaceIds: readonly string[];
}

export function SameNumberCell({
  workspaceId,
  registeredBusinessId,
  sameNumberWorkspaceIds
}: SameNumberCellProps) {
  const client = useQueryClient();
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const revoke = useMutation({
    mutationFn: () => revokeOperatorCustomerBusiness(workspaceId, registeredBusinessId),
    onSuccess: async () => {
      setAsking(false);
      await client.invalidateQueries({ queryKey: operatorQueryKeys.customers() });
      router.refresh();
    },
    onError: () =>
      notifyFailure('사업장을 빼지 못했어요. 화면을 새로 고친 뒤 다시 눌러 주세요.', {
        id: 'operator-revoke-business'
      })
  });

  if (sameNumberWorkspaceIds.length === 0) return null;
  return (
    <span className='inline-flex flex-wrap items-center gap-1.5'>
      <ToneTag tone='caution'>같은 번호</ToneTag>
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
        <span className='inline-flex items-center gap-1'>
          <LoadingButton
            size='sm'
            variant='ghost'
            className='text-danger hover:text-danger'
            loading={revoke.isPending}
            onClick={() => revoke.mutate()}
          >
            빼기 확인
          </LoadingButton>
          <Button size='sm' variant='ghost' onClick={() => setAsking(false)}>
            그대로 두기
          </Button>
        </span>
      ) : (
        <Button
          size='sm'
          variant='ghost'
          className='text-danger hover:text-danger'
          onClick={() => setAsking(true)}
        >
          이 고객에서 빼기
        </Button>
      )}
    </span>
  );
}
