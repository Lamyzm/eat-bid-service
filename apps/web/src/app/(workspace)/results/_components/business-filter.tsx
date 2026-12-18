/**
 * @module 책임: 결과의 사업장 고르기 — 칩 하나(`사업장 N곳` 또는 고른 이름)와 그 아래 판의 라디오 줄(사업장 전체 + 사업장마다) — 를
 * 그린다. 사업장이 하나뿐인 계정에는 고를 것이 없어 부르는 쪽이 두지 않는다.
 *
 * core9 칩의 `· 값 받는 곳 M곳`은 두지 않는다. 값 받는 곳을 가르는 것은 사업장의 넣을 지역 미정 여부인데(넣을 공고와 같은 판정), 결과
 * 응답은 사업장마다 그 사실을 싣지 않는다. 이용권만으로 세면 지역 미정 사업장까지 받는 곳으로 세어 넣을 공고와 다른 말을 한다(#1134).
 */
'use client';

import { formatCount } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';
import { RadioGroup, RadioGroupItem } from '@/shared/ui/radio-group';

import type { ResultsBusiness } from '@/app/(workspace)/results/_utils/present-results-businesses';

const ALL = 'all';

export function BusinessFilter({
  businesses,
  selected,
  onChange
}: {
  readonly businesses: readonly ResultsBusiness[];
  readonly selected: string | null;
  readonly onChange: (businessId: string | null) => void;
}) {
  const picked = businesses.find((business) => business.id === selected) ?? null;
  const label = picked === null ? `사업장 ${formatCount(businesses.length, '곳')}` : picked.name;
  return (
    <Popover>
      <PopoverTrigger
        appearance='bare'
        title={label}
        // 칩은 늘 파란 면이다(core9 `chip on`) — 이 칩은 거르기를 끄는 단추가 아니라 지금 어느 사업장을 보는지 말하는 조건 칸이라
        // `사업장 전체`도 걸린 조건이다.
        render={<Button variant='chip-brand' className='max-w-80' />}
      >
        <span className='truncate'>{label}</span>
      </PopoverTrigger>
      <PopoverContent
        variant='kit'
        align='start'
        aria-label='사업장 고르기'
        className='max-h-96 w-max max-w-sm overflow-y-auto'
      >
        <RadioGroup
          aria-label='사업장'
          className='gap-0'
          value={picked?.id ?? ALL}
          onValueChange={(value) => onChange(value === ALL ? null : String(value))}
        >
          {[{ id: ALL, name: '전체 사업장' }, ...businesses].map((business) => (
            <label
              key={business.id}
              className='flex min-h-row cursor-pointer items-center gap-2 rounded-row px-2 text-table font-semibold text-ink-1 hover:bg-press'
            >
              <RadioGroupItem value={business.id} />
              <span className='min-w-0 truncate'>{business.name}</span>
            </label>
          ))}
        </RadioGroup>
      </PopoverContent>
    </Popover>
  );
}
