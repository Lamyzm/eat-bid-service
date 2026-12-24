/**
 * @module 책임: 업체 이름을 그린다. 업체 화면이 열려 있고 어느 업체인지 알 때만 업체 상세로 가는 링크이고, 아니면 이름만 둔다(PDR-0032 결정 12).
 */
'use client';

import Link from 'next/link';

import { buildFirmRoute } from '@/routing/firm';
import { Icons } from '@/shared/ui/icons';

import { useHomeScope } from '../_hooks/use-home-scope';
import { firmNameOf } from '../_utils/firm-name';

export function FirmName({
  supplierPartyId,
  name
}: {
  readonly supplierPartyId: string | null;
  readonly name: string | null;
}) {
  const { firmPages } = useHomeScope();
  const text = firmNameOf(name);
  if (!firmPages || supplierPartyId === null)
    return <span className='min-w-0 truncate'>{text}</span>;
  return (
    <Link
      href={buildFirmRoute({ supplierPartyId })}
      // 글줄은 그대로 두고 누름 자리만 넓힌다. 마우스를 쓰는 넓은 창은 32px, 손가락으로 누르는 창은 44px이다. 아래로는 줄의 안쪽 여백(10px)까지만
      // 넓힌다. 더 내려간 자리는 다음 줄이 가져간다. 감싸는 쪽이 넘침을 자르면 넓힌 자리도 잘린다.
      className='relative inline-flex max-w-full min-w-0 items-center rounded-focus underline-offset-4 after:absolute after:-inset-x-1 after:-inset-y-1.5 hover:underline max-lg:after:-top-3.5 max-lg:after:-bottom-2.5'
    >
      <span className='min-w-0 truncate'>{text}</span>
      <Icons.chevronRight aria-hidden className='size-3.5 shrink-0' />
    </Link>
  );
}
