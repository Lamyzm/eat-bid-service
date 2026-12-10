/** @module 책임: 운영 고객 화면의 짧은 고르기(최근 변경·정렬·일괄 기간·사유)를 shadcn Select 하나의 꼴로 그린다. */
'use client';

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';

export interface SelectOption<Value extends string> {
  readonly value: Value;
  readonly label: string;
}

interface OptionSelectProps<Value extends string> {
  readonly label: string;
  readonly options: readonly SelectOption<Value>[];
  /** 기본값이 없는 질문은 `null`로 시작하고 `placeholder`를 보인다. */
  readonly value: Value | null;
  readonly onValueChange: (value: Value) => void;
  readonly placeholder?: string;
  readonly size?: 'sm' | 'default';
  readonly className?: string;
}

export function OptionSelect<Value extends string>({
  label,
  options,
  value,
  onValueChange,
  placeholder,
  size = 'sm',
  className
}: OptionSelectProps<Value>) {
  const items = Object.fromEntries(options.map((option) => [option.value, option.label]));
  return (
    <Select<Value | null>
      items={items}
      value={value}
      onValueChange={(next) => {
        if (next !== null) onValueChange(next);
      }}
    >
      <SelectTrigger size={size} aria-label={label} className={className}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
