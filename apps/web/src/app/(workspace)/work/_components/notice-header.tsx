/** @module 책임: 넣을 공고의 사업장 고르기와 수집 늦음 표지를 만들어 머리 자리에 넣는다. 고를 것이 없는 한 곳 계정에는 그 사업장 이름이 같은 자리에 선다. */
'use client';

import type { ReactNode } from 'react';

import { AccountBusinessPicker } from '@/entities/business-picker/components/account-business-picker';
import { Badge } from '@/shared/ui/badge';

import { useNoticeBusinesses } from '../_hooks/use-businesses';
import { useIntakeMarks } from '../_hooks/use-intake-marks';
import { usePickedBusinesses } from '../_hooks/use-picked-businesses';
import { noticeLate } from '../_utils/intake-late';
import { NoticeHeaderRow } from './notice-header-row';

export function NoticeHeader({ pass }: { readonly pass: ReactNode }) {
  const late = noticeLate(useIntakeMarks());
  return (
    <NoticeHeaderRow
      late={late === null ? null : <LateMark reach={late.reach} />}
      picker={<Picker />}
      pass={pass}
    />
  );
}

function Picker() {
  const { businesses } = useNoticeBusinesses();
  const { picked, pick } = usePickedBusinesses();
  return <AccountBusinessPicker businesses={businesses} picked={picked} onPick={pick} />;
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
