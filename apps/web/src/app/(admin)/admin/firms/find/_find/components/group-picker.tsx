/** @module 책임: 업체 묶음 넷 가운데 하나를 고르게 하고 그 옆에 묶은 기준이나 묶지 못하는 까닭을 적는다. 좁으면 고르기 하나로 줄인다(#1676). */
'use client';

import {
  FIRM_GROUPS,
  type FirmGroup
} from '@/app/(admin)/admin/firms/find/_utils/firm-list-search';
import { cn } from '@/shared/lib/cn';
import { groupDigits } from '@/shared/lib/number-format';
import { Segments } from '@/shared/ui/segments';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';

import type { FindView } from '../utils/find-view';
import { GROUP_NAME } from '../utils/rule-text';

interface GroupPickerProps {
  readonly view: FindView;
  /** 고른 묶음의 기준이나, 묶지 못하는 까닭이다. */
  readonly note: string;
  readonly onGroup: (group: FirmGroup) => void;
}

export function GroupPicker({
  view: { group, groupCounts, searching },
  note,
  onGroup
}: GroupPickerProps) {
  // 상호로 찾는 동안은 묶음을 가리지 않는다. 고른 것이 없게 두어야 아까 고른 묶음을 눌러 돌아갈 수 있다.
  const picked = searching ? null : group;
  const options = FIRM_GROUPS.map((value) => {
    const count = groupCounts[value];
    return {
      value,
      label: GROUP_NAME[value],
      disabled: count === null,
      count: count === null ? undefined : groupDigits(count)
    };
  });
  return (
    <div className='flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2'>
      <Segments
        label='업체 묶음'
        size='lg'
        options={options}
        value={picked}
        onPick={onGroup}
        className='hidden @4xl/find:flex'
      />
      <Select
        items={Object.fromEntries(
          options.map(({ value, label, count }) => [
            value,
            count === undefined ? label : `${label} ${count}곳`
          ])
        )}
        value={picked}
        onValueChange={(next) => {
          if (next !== null) onGroup(next);
        }}
      >
        <SelectTrigger aria-label='업체 묶음' className='w-full font-bold @4xl/find:hidden'>
          <SelectValue placeholder='업체 묶음' />
        </SelectTrigger>
        <SelectContent>
          {options.map(({ value, label, count, disabled }) => (
            <SelectItem key={value} value={value} disabled={disabled}>
              {count === undefined ? label : `${label} ${count}곳`}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p
        className={cn(
          'min-w-0 flex-1 text-control text-ink-2 tabular-nums',
          // 자리는 남긴다. 찾는 글을 적는 동안 아래 목록이 움직이지 않는다.
          searching && 'invisible'
        )}
      >
        {note}
      </p>
    </div>
  );
}
