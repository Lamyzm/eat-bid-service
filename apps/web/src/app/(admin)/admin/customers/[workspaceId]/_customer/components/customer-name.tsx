/**
 * @module 책임: `이 고객`의 이름 줄을 그 자리에서 고친다(admin-area §6.1). 비우고 저장하면 운영자 이름을 지워 상호 기본 이름으로 돌아간다. 칸을
 * 닫으면(저장·Esc·닫기) 초점을 `바꾸기` 단추로 돌려준다.
 */
'use client';

import { useRef, useState } from 'react';

import { maxOperatorCustomerNameLength, renameOperatorCustomer } from '@/api/operator';
import { useCustomerRefresh } from '@/app/(admin)/admin/customers/_hooks/use-customer-refresh';
import { useSingleMutation } from '@/shared/lib/use-single-mutation';
import { Button } from '@/shared/ui/button';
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
  const { refresh } = useCustomerRefresh();
  const [editing, setEditing] = useState(false);
  // 칸을 닫으면 칸과 단추가 사라져 초점이 body로 빠진다. 처음 그릴 때는 초점을 뺏지 않도록, 칸을 닫은 뒤 그리는 단추에만 초점을 준다.
  const returnFocus = useRef(false);
  const close = () => {
    returnFocus.current = true;
    setEditing(false);
  };
  const rename = useSingleMutation({
    mutationFn: (name: string | null) => renameOperatorCustomer(workspaceId, name),
    onSuccess: async () => {
      close();
      await refresh();
    },
    onError: () =>
      notifyFailure('이름을 저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.', {
        id: 'operator-rename'
      })
  });

  const form = useAppForm({
    defaultValues: { name: operatorName ?? '' },
    onSubmit: ({ value }) => {
      const trimmed = value.name.trim();
      rename.mutate(trimmed === '' ? null : trimmed);
    }
  });

  if (!editing) {
    return (
      <span className='flex items-center justify-end gap-2'>
        <b className='min-w-0 font-bold wrap-anywhere'>{shown}</b>
        <Button
          variant='link'
          size='sm'
          className='h-7 shrink-0 px-0'
          aria-label='이름 바꾸기'
          ref={(node) => {
            if (node === null || !returnFocus.current) return;
            returnFocus.current = false;
            node.focus();
          }}
          onClick={() => setEditing(true)}
        >
          바꾸기
        </Button>
      </span>
    );
  }

  return (
    <form.AppForm>
      <form.FormFrame blocked={rename.isPending} aria-label='이름 바꾸기' className='grid gap-2'>
        <form.AppField name='name'>
          {(field) => (
            <field.TextField
              label='이름'
              labelClassName='sr-only'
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
        <span className='flex justify-end gap-2'>
          <Button variant='ghost' size='sm' onClick={close}>
            닫기
          </Button>
          <form.SubmitButton size='sm' loading={rename.isPending}>
            저장
          </form.SubmitButton>
        </span>
      </form.FormFrame>
    </form.AppForm>
  );
}
