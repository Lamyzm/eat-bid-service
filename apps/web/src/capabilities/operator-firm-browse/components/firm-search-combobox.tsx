/**
 * @module 책임: 업체 검색 칸(사업자번호나 이름을 적으면 서버가 찾은 후보를 팝업으로 늘어놓는 알약)과 후보 한 줄을 그리고, 고른 업체의 번호를
 * 부른 쪽에 넘긴다(#251). 업체를 고른 뒤 무엇을 할지(주소의 `firm` 바꾸기·업체 화면으로 가기)는 부른 쪽이 정한다.
 */
'use client';
import { useId, useRef, useState } from 'react';

import { cn } from '@/shared/lib/cn';
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList
} from '@/shared/ui/combobox';
import { controlPillClass } from '@/shared/ui/control-pill';
import { Icons } from '@/shared/ui/icons';

import { firmSearchMaxLength, useFirmSearch } from '../hooks/use-firm-search';
import { popupEmptyText } from '../utils/firm-search-popup';
import type { FirmOption } from '../utils/firm-text';

function FirmOptionText({ option }: { readonly option: FirmOption }) {
  return (
    <span className='grid min-w-0 gap-0.5'>
      <span className='truncate text-body font-bold'>
        {option.name}
        {option.businessNumber === null ? null : (
          <span className='ml-2 text-label font-semibold text-muted-foreground tabular-nums'>
            {option.businessNumber}
          </span>
        )}
      </span>
      {option.latest === null ? null : (
        <span className='truncate text-label text-muted-foreground'>{option.latest}</span>
      )}
    </span>
  );
}

export function FirmSearchCombobox({ onChoose }: { readonly onChoose: (firmId: string) => void }) {
  const id = useId();
  const pill = useRef<HTMLSpanElement>(null);
  const [text, setText] = useState('');
  const search = useFirmSearch(text);
  const options = search.kind === 'found' ? search.options : [];
  const emptyText = popupEmptyText(search, text);

  return (
    <Combobox
      items={options.map((option) => option.firmId)}
      // 후보는 서버가 이미 골랐다. 화면이 다시 거르면 사업자번호로 찾은 후보가 이름에 그 숫자가 없어 사라진다.
      filter={null}
      value={null}
      inputValue={text}
      onInputValueChange={(next, details) => {
        // 항목을 누르면 Base UI가 칸을 그 항목 글로 채우려 한다. 칸은 사람이 적은 글만 따른다.
        if (details.reason === 'input-change' || details.reason === 'input-clear') setText(next);
      }}
      onValueChange={(next: string | null) => {
        if (next === null) return;
        setText('');
        onChoose(next);
      }}
    >
      <span
        ref={pill}
        className={cn(
          controlPillClass,
          'h-10 w-full min-w-0 gap-2 px-3 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 sm:w-64 sm:shrink-0'
        )}
      >
        <Icons.search aria-hidden className='size-4 shrink-0 text-muted-foreground' />
        <label
          htmlFor={`${id}-firm`}
          className='text-label whitespace-nowrap text-muted-foreground'
        >
          업체 검색
        </label>
        <ComboboxInput
          id={`${id}-firm`}
          placeholder='사업자번호나 이름'
          maxLength={firmSearchMaxLength}
          autoComplete='off'
          className='h-full min-w-0 border-0 bg-transparent px-0 text-body focus-visible:ring-0'
        />
      </span>
      {/* 팝업은 글자 자리가 아니라 알약에 맞춰 선다. 안 그러면 왼쪽 선이 라벨 너비만큼 어긋난다. */}
      <ComboboxContent anchor={pill} className='w-96'>
        {/* 후보가 있으면 빈 자리 글을 아예 그리지 않는다. 숨은 채로 두면 팝업 머리에 빈 띠가 남는다. */}
        {emptyText === null ? null : <ComboboxEmpty>{emptyText}</ComboboxEmpty>}
        <ComboboxList className='max-h-80 overflow-y-auto'>
          {(firmId: string) => {
            const option = options.find((entry) => entry.firmId === firmId);
            return option === undefined ? null : (
              <ComboboxItem key={firmId} value={firmId} className='py-2'>
                <FirmOptionText option={option} />
              </ComboboxItem>
            );
          }}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
