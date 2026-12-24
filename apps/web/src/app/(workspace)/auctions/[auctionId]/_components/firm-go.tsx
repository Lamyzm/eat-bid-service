/** @module 책임: 표 줄 끝에서 그 업체의 상세로 가는 화살표 링크다. 업체 화면이 닫혀 있거나 업체 번호가 없으면 자리만 남긴다. */
'use client';

import Link from 'next/link';

import { buildFirmRoute } from '@/routing/firm';
import { Icons } from '@/shared/ui/icons';

import { useAuctionScope } from '../_hooks/use-auction-scope';

export function FirmGo({ party, name }: { readonly party: string | null; readonly name: string }) {
  const { firmPages } = useAuctionScope();
  if (!firmPages || party === null) return null;
  return (
    <Link
      href={buildFirmRoute({ supplierPartyId: party })}
      aria-label={`${name} 업체 보기`}
      className='relative z-1 -my-1 inline-grid size-9 place-items-center rounded-row align-middle text-ink-3 hover:bg-press hover:text-ink-1'
    >
      <Icons.chevronRight aria-hidden className='size-4' />
    </Link>
  );
}
