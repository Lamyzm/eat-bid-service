/** @module 책임: 넣을 공고의 사업장 고르기, 전체 건수, 수집 늦음 표지를 만들어 머리 자리에 넣는다. 고를 것이 없는 한 곳 계정에는 그 사업장 이름이 같은 자리에 선다. */
'use client';

import type { ReactNode } from 'react';

import { MultiBusinessPicker } from '@/entities/business-picker/components/multi-business-picker';
import { formatCount } from '@/shared/lib/number-format';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';

import { useNoticeBusinesses } from '../_hooks/use-businesses';
import { useIntakeMarks } from '../_hooks/use-intake-marks';
import { useNoticeFilter } from '../_hooks/use-notice-filter';
import { usePickedBusinesses } from '../_hooks/use-picked-businesses';
import { noticeLate } from '../_utils/intake-late';
import { NoticeHeaderRow } from './notice-header-row';

export function NoticeHeader({ pass }: { readonly pass: ReactNode }) {
  const late = noticeLate(useIntakeMarks());
  return (
    <NoticeHeaderRow
      late={late === null ? null : <LateMark reach={late.reach} />}
      picker={<Picker />}
      facts={<Facts />}
      pass={pass}
    />
  );
}

/** 거르기 전의 전체 수다. 목록이 왜 이만큼인지를 아래 판의 수와 견줘 안다. */
function Facts() {
  const state = useNoticeFilter();
  if (state.kind !== 'ready') return null;
  const { open } = state.value;
  return (
    <>
      <span>마감 전 {formatCount(open.total)}</span>
      <span>오늘 올라온 {formatCount(open.facets.announcedToday)}</span>
    </>
  );
}

function Picker() {
  const { businesses } = useNoticeBusinesses();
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

/** 한 줄이고, 휴대폰에서만 두 줄이다. 머리가 좁은 창(1024~1279)에서는 표지만 남고 마지막 수집 시각은 읽기 도구가 읽는다. */
function LateMark({ reach }: { readonly reach: string | null }) {
  return (
    <p
      data-slot='late-mark'
      className='flex shrink-0 items-center gap-x-2 text-label font-bold text-ink-1 tabular-nums max-sm:flex-col max-sm:items-end lg:mr-1 xl:mr-3'
    >
      <Badge
        variant='caution'
        className='lg:max-xl:w-min lg:max-xl:px-1 lg:max-xl:text-center lg:max-xl:leading-4 lg:max-xl:whitespace-normal'
      >
        수집 늦음
      </Badge>
      {reach === null ? null : <span className='whitespace-nowrap lg:max-xl:sr-only'>{reach}</span>}
    </p>
  );
}
