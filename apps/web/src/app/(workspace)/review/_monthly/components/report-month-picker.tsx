/**
 * @module 책임: 월별 보고 머리의 `지난 리포트` 칩을 눌러 창 안의 다른 달 리포트로 가는 여닫이를 그린다. 달은 주소가 소유한다(`month`).
 */
'use client';

import Link from 'next/link';

import { Button } from '@/shared/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLinkItem,
  DropdownMenuTrigger
} from '@/shared/ui/dropdown-menu';
import { Icons } from '@/shared/ui/icons';

import type { ReportMonthChoice } from '../utils/monthly-report-block';

export function ReportMonthPicker({ choices }: { readonly choices: readonly ReportMonthChoice[] }) {
  if (choices.length < 2) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant='chip' />}>
        지난 리포트
        <Icons.chevronDown aria-hidden className='size-4' />
      </DropdownMenuTrigger>
      <DropdownMenuContent className='min-w-44 rounded-panel' side='bottom' align='end'>
        {choices.map((choice) => (
          <DropdownMenuLinkItem
            key={choice.month}
            closeOnClick
            render={
              <Link
                href={choice.href}
                aria-label={choice.label}
                aria-current={choice.selected ? 'page' : undefined}
              />
            }
            className='aria-[current=page]:font-bold'
          >
            {choice.label}
          </DropdownMenuLinkItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
