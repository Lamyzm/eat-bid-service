/**
 * @module 책임: 고객 화면 머리의 고객 이름을 연필로 그 자리에서 고친다(admin-area §6.1). 비우고 저장하면 운영자 이름을 지워 상호 기본
 * 이름으로 돌아간다. 칸을 닫으면(저장·Esc·닫기) 초점을 연필 단추로 돌려준다.
 */
'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';

import {
  maxOperatorCustomerNameLength,
  operatorQueryKeys,
  renameOperatorCustomer
} from '@/api/operator';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';
import { useAppForm } from '@/shared/ui/form';
import { notifyFailure } from '@/shared/ui/notify';

interface CustomerNameProps {
  readonly workspaceId: string;
  /** 지금 보이는 이름(운영자 이름 또는 상호 기본 이름)이다. */
  readonly shown: string;
  /** 운영자가 넣은 이름이다. 없으면 빈 칸에서 시작한다. */
  readonly operatorName: string | null;
}

export function CustomerName({ workspaceId, shown, operatorName }: CustomerNameProps) {
  const client = useQueryClient();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  // 칸을 닫으면 칸과 단추가 사라져 초점이 body로 빠진다. 연 자리(연필)로 돌아가야 키보드·낭독기 사용자가 제자리에서 이어 간다.
  // 처음 그릴 때는 초점을 뺏지 않도록, 칸을 닫은 뒤 그리는 연필에만 초점을 준다.
  const returnFocus = useRef(false);
  const close = () => {
    returnFocus.current = true;
    setEditing(false);
  };
  const rename = useMutation({
    mutationFn: (name: string | null) => renameOperatorCustomer(workspaceId, name),
    onSuccess: async () => {
      close();
      await client.invalidateQueries({ queryKey: operatorQueryKeys.customers() });
      router.refresh();
    },
    onError: () =>
      notifyFailure('이름을 저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.', {
        id: 'operator-rename'
      })
  });

  // 값은 폼이 소유한다. 비우고 저장하면 운영자 이름을 지워(null) 상호 기본 이름으로 돌아간다.
  const form = useAppForm({
    defaultValues: { name: operatorName ?? '' },
    onSubmit: ({ value }) => {
      const trimmed = value.name.trim();
      rename.mutate(trimmed === '' ? null : trimmed);
    }
  });

  if (!editing) {
    return (
      <span className='inline-flex items-center gap-1'>
        <h1 id='customer-title' className='text-title font-extrabold tracking-tight'>
          {shown}
        </h1>
        <Button
          variant='ghost'
          size='icon'
          aria-label='고객 이름 고치기'
          ref={(node) => {
            if (node === null || !returnFocus.current) return;
            returnFocus.current = false;
            node.focus();
          }}
          onClick={() => setEditing(true)}
        >
          <Icons.edit aria-hidden />
        </Button>
      </span>
    );
  }

  return (
    <form.AppForm>
      <form.FormFrame
        blocked={rename.isPending}
        aria-label='고객 이름 고치기'
        className='flex items-center gap-2'
      >
        <h1 id='customer-title' className='sr-only'>
          {shown}
        </h1>
        <form.AppField name='name'>
          {(field) => (
            <field.TextField
              label='고객 이름'
              labelClassName='sr-only'
              fieldClassName='w-72'
              autoFocus
              maxLength={maxOperatorCustomerNameLength}
              placeholder={shown}
              onKeyDown={(event) => {
                if (event.key === 'Escape') close();
              }}
              className='h-10 text-body'
            />
          )}
        </form.AppField>
        <form.SubmitButton size='sm' loading={rename.isPending}>
          저장
        </form.SubmitButton>
        <Button variant='ghost' size='sm' onClick={close}>
          닫기
        </Button>
      </form.FormFrame>
    </form.AppForm>
  );
}
