/**
 * @module 책임: 판 위 한 줄 — 왼쪽 지금 날짜와 시각, 오른쪽 사업장 고르기 — 를 그린다. 사업장이 한 곳이라 고르기가 없어도 줄 높이는 같아, 판의 자리와
 * 높이가 계정마다 다르지 않다.
 */
'use client';

import { MultiBusinessPicker } from '@/entities/business-picker/components/multi-business-picker';

import { useHome } from '../_hooks/use-home';
import { useHomeBusinesses } from '../_hooks/use-home-businesses';
import { usePickedBusinesses } from '../_hooks/use-picked-businesses';
import { useServerNow } from '../_hooks/use-server-now';
import { nowTitle } from '../_utils/kst-text';
import { HomeHeaderRow } from './home-header-row';
import { IntakeLateMark } from './intake-late-mark';

export function HomeHeader() {
  const state = useHome();
  const { businesses } = useHomeBusinesses();
  const { picked, pick } = usePickedBusinesses();
  return (
    <HomeHeaderRow>
      <div className='flex min-w-0 items-center gap-3'>
        <IntakeLateMark />
        {state.kind === 'ready' ? <Now asOf={state.value.basis.asOf} /> : null}
      </div>
      <MultiBusinessPicker
        mode='account'
        businesses={businesses.map(({ businessId, shortName, supplierPartyId }) => ({
          businessId,
          name: shortName,
          hasRecord: supplierPartyId !== null
        }))}
        value={picked}
        onChange={pick}
      />
    </HomeHeaderRow>
  );
}

function Now({ asOf }: { readonly asOf: string }) {
  return (
    <p className='truncate text-control text-ink-2 tabular-nums max-sm:text-table max-sm:peer-data-[slot=late-mark]:hidden'>
      {nowTitle(useServerNow(asOf, 'minute'))}
    </p>
  );
}
