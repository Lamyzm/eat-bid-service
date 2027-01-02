/** @module 책임: 번호를 찾는 동안 파란 칸에 사업자번호를 보이고 복사하게 한다. 상호가 같은 업체가 많아, 찾은 곳의 사업자번호와 견줘야 맞는 업체인지 안다(#1685). */
'use client';

import { businessNumberText } from '@/app/(admin)/admin/_utils/operator-text';
import { CopyValue } from '@/shared/ui/copy-value';

import { useFirmAbout } from '../hooks/use-firm-about';

export function BusinessNumber({ supplierPartyId }: { readonly supplierPartyId: string }) {
  const { about } = useFirmAbout(supplierPartyId);
  const number = about?.firm.businessNumber ?? null;
  // 읽는 동안에도 한 줄을 잡아 아래 글이 밀리지 않는다.
  if (number === null) return <p className='mt-1 h-6' />;
  return (
    <p className='mt-1 flex h-6 items-center gap-1.5 text-control font-medium text-tile-sub tabular-nums'>
      사업자번호
      {/* 업체를 찾는 다른 사이트에 붙여 넣는 값이라 하이픈을 뺀다. */}
      <CopyValue
        chip
        value={number}
        label='사업자번호'
        className='relative inline-flex items-center gap-1.5 rounded-focus text-tile-ink after:absolute after:-inset-x-1 after:-inset-y-2'
        chipClassName='bg-(--eb-tile-blue-action) text-tile-ink'
      >
        {businessNumberText(number)}
      </CopyValue>
    </p>
  );
}
