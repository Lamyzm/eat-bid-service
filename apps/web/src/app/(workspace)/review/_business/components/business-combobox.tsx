/**
 * @module 책임: 사업장이 많을 때 성적 화면 머리의 사업장 고르개를 검색해 고르는 칸으로 그리고, 고른 칸의 주소로 이동한다.
 *
 * 주소는 서버 조립이 칸마다 미리 만들어 둔다. 이 칸은 주소를 만들지 않고 고른 칸의 것을 그대로 따라간다 — 기간 고르개와 같은 규칙으로
 * 주소가 만들어지게 한 곳에 둔다.
 */
'use client';

import { useRouter } from 'next/navigation';
import { useId, useTransition } from 'react';

import { cn } from '@/shared/lib/cn';
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
  ComboboxValue
} from '@/shared/ui/combobox';

import type { BusinessChoice } from '@/app/(workspace)/review/load-review-page';

export function BusinessCombobox({ choices }: { readonly choices: readonly BusinessChoice[] }) {
  const id = useId();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const selected = choices.find((choice) => choice.selected) ?? null;
  return (
    <div data-slot='business-picker' aria-busy={pending} className='flex items-center gap-2'>
      <span id={`${id}-label`} className='text-label font-semibold text-ink-2'>
        사업장
      </span>
      <Combobox
        items={[...choices]}
        // 이름 몇 글자를 적고 Enter만 눌러도 첫 사업장으로 가게 한다.
        autoHighlight
        value={selected}
        itemToStringLabel={(choice: BusinessChoice) => choice.label}
        isItemEqualToValue={(choice: BusinessChoice, value: BusinessChoice) =>
          choice.businessId === value.businessId
        }
        onValueChange={(next: BusinessChoice | null) => {
          if (next === null || next.selected) return;
          startTransition(() => router.push(next.href, { scroll: false }));
        }}
      >
        <ComboboxTrigger
          aria-labelledby={`${id}-label`}
          className={cn('h-10 w-64 px-3 text-body font-bold', pending && 'opacity-70')}
        >
          <span className='truncate'>
            <ComboboxValue />
          </span>
        </ComboboxTrigger>
        <ComboboxContent align='end' className='w-80'>
          <div className='p-1'>
            <ComboboxInput
              aria-label='사업장 찾기'
              placeholder='사업장 이름'
              autoComplete='off'
              className='h-9 w-full text-body'
            />
          </div>
          {/* 걸리는 사업장이 있으면 빈 자리 글이 비어 있다. 그 여백이 입력 칸 아래 빈 띠로 남지 않게 숨긴다. */}
          <ComboboxEmpty className='empty:hidden'>그런 사업장이 없어요</ComboboxEmpty>
          <ComboboxList className='max-h-80 overflow-y-auto'>
            {(choice: BusinessChoice) => (
              <ComboboxItem
                key={choice.businessId ?? 'all'}
                value={choice}
                className='py-2 text-body'
              >
                <span className='truncate'>{choice.label}</span>
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    </div>
  );
}
