/** @module 책임: 계정의 등록 사업장으로 화면을 좁히는 머리 자리를 만든다. 고를 것이 없는 한 곳 계정에는 그 사업장 이름이 같은 자리에 선다. */
'use client';

import { Button } from '@/shared/ui/button';

import { MultiBusinessPicker } from './multi-business-picker';

export interface PickableBusiness {
  readonly businessId: string;
  readonly shortName: string;
  /** eaT 업체와 이어지지 않은 사업장은 null이고, 넣은 기록이 없다. */
  readonly supplierPartyId: string | null;
}

export function AccountBusinessPicker({
  businesses,
  picked,
  onPick
}: {
  readonly businesses: readonly PickableBusiness[];
  /** 비면 모든 사업장이다. */
  readonly picked: readonly string[];
  readonly onPick: (businessIds: readonly string[]) => void;
}) {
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
        onChange={onPick}
      />
    );
  // 고를 목록이 없는데(사업장이 한 곳이거나 목록을 못 읽었거나) 주소가 사업장을 좁혀 놓았다. 좁힌 것을 풀 길을 남긴다.
  if (picked.length > 0)
    return (
      <Button variant='neutral' className='shrink-0' onClick={() => onPick([])}>
        전체 사업장 보기
      </Button>
    );
  return only === undefined ? null : (
    <p className='truncate px-2 text-control font-bold text-ink-1'>{only.shortName}</p>
  );
}
