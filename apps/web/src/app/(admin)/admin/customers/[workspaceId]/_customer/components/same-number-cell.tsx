/**
 * @module 책임: 사업장 줄에서 같은 사업자번호를 가진 다른 고객을 보이고, 이 고객에서 그 사업장을 빼는 조치를 맡는다(#473).
 * 같은 번호는 값을 막지 않으므로 운영자가 보고 고르는 자리다 — 다른 고객 쪽 조치(빼기·해지)는 그 고객 화면에서 한다.
 */
'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import { operatorQueryKeys, revokeOperatorCustomerBusiness } from '@/api/operator';
import { buildCustomerRoute } from '@/routing/admin';
import { Button } from '@/shared/ui/button';
import { LoadingButton } from '@/shared/ui/loading-button';
import { notifyFailure } from '@/shared/ui/notify';

import { ToneTag } from '@/app/(admin)/admin/customers/_components/tone-tag';

interface SameNumberCellProps {
  readonly workspaceId: string;
  readonly registeredBusinessId: string;
  /** 읽는 프로그램이 어느 사업장의 단추인지 알게 단추 이름에 붙인다. 표의 줄마다 같은 단추가 되풀이된다. */
  readonly businessLabel: string;
  readonly sameNumberWorkspaceIds: readonly string[];
}

export function SameNumberCell({
  workspaceId,
  registeredBusinessId,
  businessLabel,
  sameNumberWorkspaceIds
}: SameNumberCellProps) {
  const client = useQueryClient();
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  // 확인 단계로 바뀌면 누른 단추가 사라진다. 초점은 안전한 쪽(그대로 두기)으로, 물러서면 처음 단추로 돌린다 — 빼기에는 주지 않는다.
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
  const revoke = useMutation({
    mutationFn: () => revokeOperatorCustomerBusiness(workspaceId, registeredBusinessId),
    onSuccess: async () => {
      moved.current = false;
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
        // 그대로 두기를 앞에 둔다 — 처음 단추와 같은 자리에 빼기가 오면 두 번 누름 한 번으로 빠진다.
        <span
          role='group'
          aria-label={`${businessLabel} 빼기 확인`}
          className='inline-flex items-center gap-1'
        >
          <Button
            ref={keep}
            size='sm'
            variant='ghost'
            disabled={revoke.isPending}
            onClick={() => ask(false)}
          >
            그대로 두기
          </Button>
          <LoadingButton
            size='sm'
            variant='ghost'
            className='text-danger hover:text-danger'
            aria-label={`${businessLabel} 이 고객에서 빼기 확인`}
            loading={revoke.isPending}
            onClick={() => revoke.mutate()}
          >
            빼기 확인
          </LoadingButton>
        </span>
      ) : (
        <Button
          ref={start}
          size='sm'
          variant='ghost'
          className='text-ink-3'
          aria-label={`${businessLabel} 이 고객에서 빼기`}
          onClick={() => ask(true)}
        >
          이 고객에서 빼기
        </Button>
      )}
    </span>
  );
}
