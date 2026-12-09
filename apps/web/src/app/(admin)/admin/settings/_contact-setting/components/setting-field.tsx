/** @module 책임: 운영 설정 입력 칸 하나(라벨·입력·그 칸의 틀림 글)를 틀린 칸만 표시하고 글을 칸에 묶는 꼴로 그린다(#401). */
'use client';

import type { ComponentProps } from 'react';

import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';

interface SettingFieldProps extends Omit<
  ComponentProps<typeof Input>,
  'id' | 'aria-invalid' | 'aria-describedby'
> {
  readonly id: string;
  readonly label: string;
  readonly error: string | undefined;
}

export function SettingField({ id, label, error, ...input }: SettingFieldProps) {
  const errorId = `${id}-error`;
  return (
    <div className='grid gap-1.5'>
      <Label htmlFor={id}>{label}</Label>
      <Input
        {...input}
        id={id}
        aria-invalid={error === undefined ? undefined : true}
        aria-describedby={error === undefined ? undefined : errorId}
      />
      {error === undefined ? null : (
        <p id={errorId} className='text-label font-semibold text-destructive'>
          {error}
        </p>
      )}
    </div>
  );
}
