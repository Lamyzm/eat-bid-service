/** @module 책임: 고르는 창에서 여럿을 켜고 끄는 한 줄 — 네모 칸, 이름, 오른쪽 숫자 — 을 그린다. 줄 어디를 눌러도 켜진다. */
'use client';

import type { ReactNode } from 'react';

import { Checkbox } from '@/shared/ui/checkbox';

export function PickRow({
  checked,
  disabled = false,
  count,
  onToggle,
  children
}: {
  readonly checked: boolean;
  readonly disabled?: boolean;
  readonly count: string;
  readonly onToggle: () => void;
  readonly children: ReactNode;
}) {
  return (
    <label className='flex min-h-10 cursor-pointer items-center gap-2.5 rounded-row px-2 text-label font-semibold text-ink-1 hover:bg-press has-disabled:cursor-default has-disabled:text-ink-3 has-disabled:hover:bg-transparent'>
      <Checkbox checked={checked} disabled={disabled} onCheckedChange={onToggle} />
      <span className='min-w-0 flex-1 truncate'>{children}</span>
      <span className='shrink-0 font-medium text-ink-2 tabular-nums'>{count}</span>
    </label>
  );
}
