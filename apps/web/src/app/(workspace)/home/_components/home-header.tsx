/** @module 책임: 홈의 지금 날짜·시각과 사업장 고르기를 만들어 머리 자리에 넣는다. 고르기는 머리에서 늘 같은 폭이라, 긴 이름을 골라도 옆 칸이 움직이지 않는다. */
'use client';

import { MultiBusinessPicker } from '@/entities/business-picker/components/multi-business-picker';

import { useHome } from '../_hooks/use-home';
import { useHomeBusinesses } from '../_hooks/use-home-businesses';
import { usePickedBusinesses } from '../_hooks/use-picked-businesses';
import { useServerNow } from '../_hooks/use-server-now';
import { nowTitle } from '../_utils/kst-text';
import { HomeHeaderRow } from './home-header-row';

export function HomeHeader() {
  const state = useHome();
  const { businesses } = useHomeBusinesses();
  const { picked, pick } = usePickedBusinesses();
  return (
    <HomeHeaderRow
      now={state.kind === 'ready' ? <Now asOf={state.value.basis.asOf} /> : null}
      picker={
        <MultiBusinessPicker
          mode='account'
          businesses={businesses.map(({ businessId, shortName, supplierPartyId }) => ({
            businessId,
            name: shortName,
            hasRecord: supplierPartyId !== null
          }))}
          value={picked}
          onChange={pick}
          className='shrink-0 lg:w-49 xl:w-56'
        />
      }
    />
  );
}

function Now({ asOf }: { readonly asOf: string }) {
  return (
    <p className='truncate text-control text-ink-2 tabular-nums max-sm:text-table'>
      {nowTitle(useServerNow(asOf, 'minute'))}
    </p>
  );
}
