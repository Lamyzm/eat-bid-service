/** @module 책임: 업체 이름을 업체 상세로 잇는다. 업체 화면이 닫혀 있거나 eaT에서 찾지 못한 업체면 이름만 보인다. */
'use client';

import Link from 'next/link';

import { buildFirmRoute } from '@/routing/firm';
import { cn } from '@/shared/lib/cn';
import { Icons } from '@/shared/ui/icons';

import { useBoardScope } from '../_hooks/use-board-scope';
import { QUIET_LINK } from '../_utils/quiet-link';

export function FirmLink({
  supplierPartyId,
  name,
  className
}: {
  readonly supplierPartyId: string | null;
  readonly name: string;
  readonly className?: string;
}) {
  const { firmPages } = useBoardScope();
  if (!firmPages || supplierPartyId === null)
    return <span className={cn('truncate font-bold', className)}>{name}</span>;
  return (
    <Link href={buildFirmRoute({ supplierPartyId })} className={cn(QUIET_LINK, className)}>
      <span className='min-w-0 wrap-anywhere whitespace-normal'>{name}</span>
      <Icons.chevronRight aria-hidden className='size-4 shrink-0 text-ink-3' />
    </Link>
  );
}
