/**
 * @module 책임: 업체 상세 머리 — 업체 실명 제목과 `내 사업장` 표지, 오른쪽 사실 칸(주로 낸 지역 링크·마지막 투찰·이전 이름) — 을 그린다.
 */
import Link from 'next/link';

import { Badge } from '@/shared/ui/badge';
import { FactList } from '@/shared/ui/fact-list';

import type { FirmHeadingView } from '../_utils/firm-view';
import { FirmsTitle } from '@/app/(workspace)/firms/_components/firms-frame';

export function FirmHeading({ view }: { readonly view: FirmHeadingView }) {
  const facts = [
    ...(view.mainArea === null
      ? []
      : [
          {
            term: '주로 낸 지역',
            detail: (
              <Link
                href={view.mainArea.href}
                className='font-semibold text-brand-strong underline-offset-4 hover:underline focus-visible:underline'
              >
                {view.mainArea.text}
              </Link>
            )
          }
        ]),
    ...view.facts
  ];
  return (
    <div className='flex flex-wrap items-end justify-between gap-x-8 gap-y-3'>
      <div className='flex min-w-0 items-center gap-2'>
        <FirmsTitle>{view.name}</FirmsTitle>
        {view.mine === null ? null : <Badge variant='kit'>내 사업장</Badge>}
      </div>
      {facts.length === 0 ? null : (
        <FactList items={facts} className='tabular-nums md:justify-end' />
      )}
    </div>
  );
}
