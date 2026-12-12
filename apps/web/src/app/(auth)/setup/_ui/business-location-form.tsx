/**
 * @module 책임: 등록 사업자 하나의 사업장 주소 칸을 TanStack Form으로 받아(ADR 0023, #868) 저장·삭제 command를 고르고, 그 pending·실패
 * 문구를 소유한다.
 */
'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId } from 'react';

import {
  accountQueries,
  clearMyBusinessLocation,
  setMyBusinessLocation,
  type PrivateWorkspaceScope,
  type RegisteredBusiness
} from '@/api/account';
import { Button } from '@/shared/ui/button';
import { Field, FieldLabel } from '@/shared/ui/field';
import { useAppForm } from '@/shared/ui/form';
import { Input } from '@/shared/ui/input';

interface BusinessLocationFormProps {
  readonly business: RegisteredBusiness;
  readonly scope: PrivateWorkspaceScope;
  readonly canWrite: boolean;
}

export function BusinessLocationForm({ business, scope, canWrite }: BusinessLocationFormProps) {
  const client = useQueryClient();
  const inputId = useId();
  const messageId = useId();

  const invalidate = () =>
    client.invalidateQueries({ queryKey: accountQueries.businesses(scope).queryKey });

  const save = useMutation({
    mutationFn: (addressText: string) =>
      setMyBusinessLocation({ businessId: business.businessId, addressText }),
    onSuccess: invalidate
  });
  const clear = useMutation({
    mutationFn: () => clearMyBusinessLocation({ businessId: business.businessId }),
    onSuccess: () => {
      form.setFieldValue('address', '');
      return invalidate();
    }
  });

  const pending = save.isPending || clear.isPending;
  const failed = save.isError || clear.isError;

  const form = useAppForm({
    defaultValues: { address: business.location?.addressText ?? '' },
    onSubmit: ({ value }) => {
      if (pending) return;
      const trimmed = value.address.trim();
      // 비운 입력은 빈 문자열 저장이 아니라 미설정으로 되돌리는 별도 command다(ADR 0032 §8).
      if (trimmed === '') {
        if (business.location !== null) clear.mutate();
        return;
      }
      save.mutate(trimmed);
    }
  });

  return (
    <form.AppForm>
      <form.FormFrame className='grid gap-2'>
        <form.AppField name='address'>
          {(field) => (
            <Field>
              <FieldLabel htmlFor={inputId}>사업장 주소 (선택)</FieldLabel>
              <div className='flex flex-wrap gap-2'>
                <Input
                  id={inputId}
                  name={field.name}
                  value={field.state.value}
                  autoComplete='off'
                  placeholder='예: 서울특별시 중구 세종대로 110'
                  className='min-w-0 flex-1'
                  disabled={!canWrite}
                  aria-describedby={messageId}
                  onChange={(event) => field.handleChange(event.target.value)}
                />
                <form.SubmitButton loading={pending} loadingLabel='저장 중…' disabled={!canWrite}>
                  저장
                </form.SubmitButton>
                {business.location !== null ? (
                  <Button
                    type='button'
                    variant='outline'
                    disabled={!canWrite || pending}
                    onClick={() => clear.mutate()}
                  >
                    주소 지우기
                  </Button>
                ) : null}
              </div>
            </Field>
          )}
        </form.AppField>
        <p
          id={messageId}
          role={failed ? 'alert' : undefined}
          className='text-xs text-muted-foreground'
        >
          {failed ? '주소를 저장하지 못했습니다. 다시 시도해 주세요.' : '주소는 직접 입력합니다.'}
        </p>
      </form.FormFrame>
    </form.AppForm>
  );
}
