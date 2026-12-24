/** @module 책임: 결과 화면의 기간 고르기와 사업장 고르기를 만들어 머리 자리에 넣는다. 고를 것이 없는 한 곳 계정에는 그 사업장 이름이 같은 자리에 선다. */
'use client';

import { MultiBusinessPicker } from '@/entities/business-picker/components/multi-business-picker';
import { Button } from '@/shared/ui/button';

import { useBoardBusinesses } from '../_hooks/use-board-businesses';
import { usePickedBusinesses } from '../_hooks/use-picked-businesses';
import { BoardHeaderRow } from './board-header-row';
import { LateMark } from './late-mark';
import { PeriodPicker } from './period-picker';

/** @param period 넣은 공고가 하나도 없는 계정에는 고를 기간이 없다. */
export function BoardHeader({ period = true }: { readonly period?: boolean }) {
  return (
    <BoardHeaderRow
      late={<LateMark />}
      period={period ? <PeriodPicker /> : null}
      picker={<Picker />}
    />
  );
}

function Picker() {
  const { businesses } = useBoardBusinesses();
  const { picked, pick } = usePickedBusinesses();
  const [only] = businesses;
  if (businesses.length > 1)
    return (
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
    );
  // 고를 목록이 없는데(사업장이 한 곳이거나 목록을 못 읽었거나) 주소가 사업장을 좁혀 놓았다. 좁힌 것을 풀 길을 남긴다.
  if (picked.length > 0)
    return (
      <Button variant='neutral' className='shrink-0' onClick={() => pick([])}>
        전체 사업장 보기
      </Button>
    );
  return only === undefined ? null : (
    <p className='truncate px-2 text-control font-bold text-ink-1'>{only.shortName}</p>
  );
}
