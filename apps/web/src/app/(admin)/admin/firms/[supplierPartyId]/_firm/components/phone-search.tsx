/** @module 책임: 번호를 찾는 동안 견줄 상호, 사업자번호, 지역·품목과 지도 검색 링크를 그린다(#1689). 상호가 같은 업체가 많아 셋을 함께 보인다. */
import { businessNumberText } from '@/app/(admin)/admin/_utils/operator-text';
import { buttonVariants } from '@/shared/ui/button';
import { CopyValue } from '@/shared/ui/copy-value';
import { Icons } from '@/shared/ui/icons';

import type { PhoneSearch as Search } from '../utils/phone-search';

export function PhoneSearch({ search }: { readonly search: Search }) {
  const { name, businessNumber, place, maps } = search;
  return (
    <div className='grid gap-3'>
      <dl className='grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-control [&_dd]:font-semibold [&_dd]:wrap-anywhere [&_dt]:text-ink-2'>
        {name === null ? null : (
          <>
            <dt>상호</dt>
            <dd>{name}</dd>
          </>
        )}
        {businessNumber === null ? null : (
          <>
            <dt>사업자번호</dt>
            <dd>
              {/* 업체를 찾는 다른 사이트에 붙여 넣는 값이라 하이픈을 뺀다. 열 자리만 받는 칸이 있다. */}
              <CopyValue
                chip
                value={businessNumber}
                label='사업자번호'
                className='relative inline-flex items-baseline gap-2 rounded-focus tabular-nums after:absolute after:-inset-x-1 after:-inset-y-2'
              >
                {businessNumberText(businessNumber)}
              </CopyValue>
            </dd>
          </>
        )}
        {place === null ? null : (
          <>
            <dt>지역·품목</dt>
            <dd>{place}</dd>
          </>
        )}
      </dl>
      {maps.length === 0 ? null : (
        <div className='grid grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] gap-2'>
          {maps.map((map) => (
            <MapLink key={map.name} href={map.href}>
              {map.name}에서 찾기
            </MapLink>
          ))}
        </div>
      )}
    </div>
  );
}

export function MapLink({
  href,
  children
}: {
  readonly href: string;
  readonly children: React.ReactNode;
}) {
  return (
    <a
      href={href}
      target='_blank'
      rel='noopener noreferrer'
      className={buttonVariants({ variant: 'outline' })}
    >
      {children}
      <Icons.externalLink aria-hidden className='size-3.5' />
      <span className='sr-only'>(새 창)</span>
    </a>
  );
}
