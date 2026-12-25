/** @module 책임: 사업장 이름을 업체 상세로 잇는다. 업체 화면이 닫혀 있거나 eaT 명단에서 아직 찾지 못한 사업장이면 이름만 보인다. */
'use client';

import Link from 'next/link';

import { buildFirmRoute } from '@/routing/firm';
import { Icons } from '@/shared/ui/icons';

import { useAccountScope } from '@/app/(workspace)/account/_hooks/use-account-scope';

export function FirmLink({
  supplierPartyId,
  name
}: {
  readonly supplierPartyId: string | null;
  readonly name: string;
}) {
  const { firmPages } = useAccountScope();
  if (!firmPages || supplierPartyId === null)
    return <span className='font-bold wrap-anywhere whitespace-normal'>{name}</span>;
  return (
    <Link
      href={buildFirmRoute({ supplierPartyId })}
      className='relative inline-flex max-w-full after:absolute after:inset-x-0 after:-inset-y-3 min-w-0 items-center rounded-focus font-bold underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-brand focus-visible:outline-solid'
    >
      <span className='min-w-0 wrap-anywhere whitespace-normal'>{name}</span>
      <Icons.chevronRight aria-hidden className='size-4 shrink-0 text-ink-3' />
    </Link>
  );
}
