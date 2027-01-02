/**
 * @module 책임: 번호를 얻을 곳 하나를 한 칸에 세운다. 머리와 본문이 늘 같은 높이라 상태가 바뀌어도 다른 칸이 밀리지 않는다. 지우기는 어느 번호인지 보이고 한 번 더
 * 묻는다(#1685).
 */
'use client';

import { useState } from 'react';

import { cn } from '@/shared/lib/cn';

import { usePhoneCell } from '../hooks/use-phone-cell';
import type { PhoneCommands } from '../hooks/use-phone-commands';
import type { PhoneDrafts } from '../hooks/use-phone-drafts';
import type { PhoneCell } from '../utils/present-phones';
import { PhoneCellBody } from './phone-cell-body';
import { PhoneCellHead } from './phone-cell-head';
import { PhoneClearConfirm } from './phone-clear-confirm';

interface PhoneCellItemProps {
  readonly cell: PhoneCell;
  readonly commands: PhoneCommands;
  readonly drafts: PhoneDrafts;
  /** 전화에 쓸 번호를 아직 고르지 않았다. */
  readonly choosing: boolean;
}

export function PhoneCellItem({ cell, commands, drafts, choosing }: PhoneCellItemProps) {
  const control = usePhoneCell(cell, commands, drafts);
  const { saved } = control;
  /** 지우기를 누를 때 보이던 칸이 바뀐 시각이다. 묻는 사이 번호가 바뀌면 창을 닫아, 본 적 없는 번호를 지우지 않는다. */
  const [asked, setAsked] = useState<string | null>(null);
  // 서버만 적는 칸은 지우면 누를 것이 남지 않아 칸이 초점을 받는다.
  const emptied = cell.writable === null && saved === null;
  return (
    <li
      ref={emptied ? control.replacement : undefined}
      tabIndex={emptied ? -1 : undefined}
      aria-label={cell.name}
      className={cn(
        '@container/cell flex min-w-0 flex-col gap-1.5 px-4 py-2.5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset',
        saved?.chosen && 'bg-brand-weak'
      )}
    >
      <PhoneCellHead cell={cell} control={control} onClear={() => setAsked(cell.seenUpdatedAt)} />
      <PhoneCellBody cell={cell} control={control} choosing={choosing} />
      {saved === null ? null : (
        <PhoneClearConfirm
          open={asked !== null && asked === cell.seenUpdatedAt}
          name={cell.name}
          phoneNumber={saved.phoneNumber}
          chosen={saved.chosen}
          onClose={() => setAsked(null)}
          onClear={() => {
            setAsked(null);
            control.remove();
          }}
        />
      )}
    </li>
  );
}
