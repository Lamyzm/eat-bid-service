/** @module 책임: 카톡으로 보낼 것 하나를 고르는 칸을 그린다. 칸 전체가 누르는 자리다(#1737). */
'use client';

import { cn } from '@/shared/lib/cn';
import { Checkbox } from '@/shared/ui/checkbox';

interface PickTileProps {
  readonly label: string;
  readonly checked: boolean;
  readonly disabled?: boolean;
  readonly onCheckedChange: (checked: boolean) => void;
}

export function PickTile({ label, checked, disabled = false, onCheckedChange }: PickTileProps) {
  return (
    <label
      className={cn(
        'flex h-11 min-w-0 items-center gap-2 rounded-control px-3 text-control font-bold',
        disabled ? 'cursor-not-allowed bg-press text-ink-3' : 'cursor-pointer',
        disabled || (checked ? 'bg-brand-weak text-ink-1' : 'bg-press text-ink-2 hover:bg-line')
      )}
    >
      <Checkbox checked={checked} disabled={disabled} onCheckedChange={onCheckedChange} />
      {label}
    </label>
  );
}
