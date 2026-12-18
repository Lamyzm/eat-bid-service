/**
 * @module 책임: 업체 상세 머리 — 꺾쇠와 업체 실명 제목, `내 사업장` 표지, 오른쪽 사실 칸(주로 낸 지역 링크·마지막 투찰·이전 이름을 한 묶음으로 위아래)
 * — 을 그린다(시안 core9 firm).
 */
import Link from 'next/link';

import { Badge } from '@/shared/ui/badge';

import type { FirmHeadingView } from '../_utils/firm-view';
import { FirmsTitle } from '@/app/(workspace)/firms/_components/firms-frame';
import { FirmBackLink } from './firm-back-link';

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
      <div className='relative flex min-w-0 items-center gap-1'>
        <FirmBackLink />
        <FirmsTitle>{view.name}</FirmsTitle>
        {view.mine === null ? null : <Badge variant='kit'>내 사업장</Badge>}
      </div>
      {facts.length === 0 ? null : (
        <dl
          data-slot='firm-facts'
          className='grid grid-cols-[auto_auto] gap-x-3 gap-y-0.5 text-table tabular-nums'
        >
          {facts.flatMap((fact) => [
            <dt key={`${fact.term}-t`} className='text-ink-3'>
              {fact.term}
            </dt>,
            <dd key={`${fact.term}-d`} className='font-medium text-ink-1'>
              {fact.detail}
            </dd>
          ])}
        </dl>
      )}
    </div>
  );
}
