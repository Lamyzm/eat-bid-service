/** @module 책임: 머리 오른쪽에서 보고 있는 기간을 글로 보이고, 기록이 두 달 이상이면 다른 달을 고르게 한다. */
'use client';

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';

import { monthName, periodText } from '../utils/present-value-orders';

interface PeriodSelectProps {
  readonly months: readonly string[];
  readonly month: string;
  readonly asOf: string;
  readonly onMonth: (month: string) => void;
}

export function PeriodSelect({ months, month, asOf, onMonth }: PeriodSelectProps) {
  const period = periodText(month, asOf);
  if (months.length < 2) return <>{period}</>;
  return (
    <Select
      value={month}
      onValueChange={(next) => {
        if (next !== null) onMonth(next);
      }}
    >
      <SelectTrigger size='sm' aria-label='기간'>
        <SelectValue>{period}</SelectValue>
      </SelectTrigger>
      <SelectContent align='end'>
        {months.map((choice) => (
          <SelectItem key={choice} value={choice}>
            {monthName(choice)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
