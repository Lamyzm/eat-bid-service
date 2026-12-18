/**
 * @module 책임: 결과의 사업장 고르기 — 단추 하나(`사업장 전체` 또는 고른 이름)와 그 아래 판(사업장 이름 찾기 + `사업장 전체`·사업장마다 줄) —
 * 를 그린다(시안 R3 `.bpop`). 사업장이 하나뿐인 계정에는 고를 것이 없어 부르는 쪽이 두지 않는다.
 */
'use client';

import { useState } from 'react';

import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';

import type { ResultsBusiness } from '@/app/(workspace)/results/_utils/present-results-businesses';

export function BusinessFilter({
  businesses,
  selected,
  onChange
}: {
  readonly businesses: readonly ResultsBusiness[];
  readonly selected: string | null;
  readonly onChange: (businessId: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const picked = businesses.find((business) => business.id === selected) ?? null;
  const label = picked === null ? '사업장 전체' : picked.name;
  const text = query.trim();
  const listed =
    text === '' ? businesses : businesses.filter((business) => business.name.includes(text));
  const choose = (businessId: string | null) => {
    onChange(businessId);
    setQuery('');
    setOpen(false);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        appearance='bare'
        title={label}
        render={<Button variant='neutral' size='sm' className='max-w-60 font-medium text-ink-2' />}
      >
        <span className='truncate'>{label}</span>
      </PopoverTrigger>
      <PopoverContent variant='kit' align='start' aria-label='사업장 고르기' className='w-72 p-2'>
        <label className='flex h-10 items-center gap-2 rounded-control bg-press px-3 text-ink-3 focus-within:ring-2 focus-within:ring-brand'>
          <span className='sr-only'>사업장 이름 찾기</span>
          <Icons.search aria-hidden className='size-4' />
          <input
            type='search'
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder='사업장 이름'
            className='h-full min-w-0 flex-1 bg-transparent text-label text-ink-1 outline-none placeholder:text-ink-3'
          />
        </label>
        <ul
          aria-label={`사업장 ${businesses.length}곳`}
          className='mt-2 max-h-90 overflow-y-auto overscroll-contain'
        >
          {text === '' ? (
            <BusinessOption
              name='사업장 전체'
              pressed={picked === null}
              onPick={() => choose(null)}
            />
          ) : null}
          {listed.length === 0 ? (
            <li className='px-3 py-2.5 text-label text-ink-3'>맞는 사업장이 없어요</li>
          ) : null}
          {listed.map((business) => (
            <BusinessOption
              key={business.id}
              name={business.name}
              pressed={picked?.id === business.id}
              onPick={() => choose(business.id)}
            />
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

function BusinessOption({
  name,
  pressed,
  onPick
}: {
  readonly name: string;
  readonly pressed: boolean;
  readonly onPick: () => void;
}) {
  return (
    <li>
      <button
        type='button'
        aria-pressed={pressed}
        onClick={onPick}
        className='flex h-10 w-full items-center rounded-control px-3 text-left text-label text-ink-1 outline-none hover:bg-press focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand aria-pressed:bg-press aria-pressed:font-medium'
      >
        <span className='min-w-0 truncate'>{name}</span>
      </button>
    </li>
  );
}
