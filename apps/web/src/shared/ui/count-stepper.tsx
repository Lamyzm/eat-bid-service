/**
 * @module 책임: 작은 정수 하나를 `−`·숫자 입력·`+`로 고르는 칸을 그린다. 고른 값은 부르는 폼이 갖는다. 비운 입력은 아직 고르지 않은 것이라
 * `null`로 알리고, 아래끝과 위끝 밖으로는 넘어가지 않는다.
 */
'use client';

import { cn } from '@/shared/lib/cn';

import { Button } from './button';
import { Icons } from './icons';
import { Input } from './input';

interface CountStepperProps {
  /** 숫자 입력의 이름이다. 두 단추는 여기에 `줄이기`·`늘리기`를 붙여 읽힌다. */
  readonly label: string;
  readonly value: number | null;
  readonly min: number;
  readonly max: number;
  readonly onChange: (value: number | null) => void;
  readonly id?: string;
  readonly invalid?: boolean;
  readonly describedBy?: string;
  readonly disabled?: boolean;
  readonly className?: string;
}

/** 입력한 글에서 숫자만 남겨 읽는다. 숫자가 없으면 아직 고르지 않은 것이다. */
function countOfInput(text: string, min: number, max: number): number | null {
  const digits = text.replace(/\D/gu, '');
  if (digits === '') return null;
  return Math.min(max, Math.max(min, Number(digits)));
}

export function CountStepper({
  label,
  value,
  min,
  max,
  onChange,
  id,
  invalid = false,
  describedBy,
  disabled = false,
  className
}: CountStepperProps) {
  // 비운 칸에서 `+`를 누르면 아래끝부터 센다.
  const current = value ?? min - 1;
  return (
    <div className={cn('flex items-center gap-1.5', className)}>
      <Button
        type='button'
        variant='outline'
        size='icon'
        className='size-11'
        aria-label={`${label} 줄이기`}
        // 끝에 닿은 단추도 초점을 지킨다. 꺼지면서 초점이 화면 밖으로 떨어지면 키보드로 이어서 고를 수 없다.
        focusableWhenDisabled
        disabled={disabled || current <= min}
        onClick={() => onChange(current - 1)}
      >
        <Icons.minus aria-hidden />
      </Button>
      <Input
        id={id}
        type='text'
        inputMode='numeric'
        autoComplete='off'
        aria-label={label}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        disabled={disabled}
        value={value === null ? '' : String(value)}
        onChange={(event) => onChange(countOfInput(event.target.value, min, max))}
        className='h-11 min-w-0 flex-1 text-center text-section font-extrabold tabular-nums'
      />
      <Button
        type='button'
        variant='outline'
        size='icon'
        className='size-11'
        aria-label={`${label} 늘리기`}
        focusableWhenDisabled
        disabled={disabled || current >= max}
        onClick={() => onChange(current + 1)}
      >
        <Icons.add aria-hidden />
      </Button>
    </div>
  );
}
