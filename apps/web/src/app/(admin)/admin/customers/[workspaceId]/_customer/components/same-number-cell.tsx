/**
 * @module 책임: 사업장 줄에서 같은 사업자번호를 가진 다른 고객을 보이고, 이 고객에서 그 사업장을 빼는 조치를 맡는다(#473).
 * 같은 번호는 값을 막지 않으므로 운영자가 보고 고르는 자리다 — 다른 고객 쪽 조치(빼기·해지)는 그 고객 화면에서 한다.
 */
'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

import { operatorQueryKeys, revokeOperatorCustomerBusiness } from '@/api/operator';
import { buildCustomerRoute } from '@/routing/admin';
import { Button } from '@/shared/ui/button';
import { LoadingButton } from '@/shared/ui/loading-button';
import { notifyFailure } from '@/shared/ui/notify';

import { ToneTag } from '@/shared/ui/tone-tag';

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
    // 확인 단계를 그대로 둔 채 줄이 사라지기를 기다린다 — 처음 단추로 돌아가면 그 사이 다시 누를 수 있다.
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: operatorQueryKeys.customers() });
      document.getElementById(headingId)?.focus();
      router.refresh();
    },
    onError: () =>
      notifyFailure('사업장을 빼지 못했어요. 화면을 새로 고친 뒤 다시 눌러 주세요.', {
        id: 'operator-revoke-business'
      })
  });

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
        <span
          role='group'
          aria-label={businessLabel}
          className='inline-flex items-center gap-1'
        >
          <Button
            ref={keep}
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
          ref={start}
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
