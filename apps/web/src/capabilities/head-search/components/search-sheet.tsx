/**
 * @module 책임: 1024 아래 폭에서 `찾기` 단추가 여는 화면 덮는 찾기 판 — 위 칸과 닫기, 아래 같은 판 몸 — 을 그린다(#997 안 2, 375 폭).
 *
 * 대화상자의 열림이 콤보박스의 열림이다(Base UI 안내: Dialog 안 inline Combobox는 열림을 대화상자에 묶어야 닫을 때 친 글·고른 줄이 비워진다).
 * 초점 가둠과 닫은 뒤 `찾기` 단추로 돌아가는 일은 Dialog가 한다.
 */
'use client';

import { useId, useState } from 'react';

import { Combobox, ComboboxInput } from '@/shared/ui/combobox';
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/shared/ui/dialog';
import { Icons } from '@/shared/ui/icons';

import { headSearchMaxLength, useHeadSearch } from '../hooks/use-head-search';
import { panelView, searchPlaceholder } from '../utils/panel-view';
import {
  BUSINESS_CHIPS_TOUCH,
  type HeadSearchBusiness,
  type HeadSearchMenuGroup,
  type SearchOption
} from '../utils/search-options';
import { SearchPanelBody } from './search-panel-body';

interface SearchSheetProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly menuGroups: readonly HeadSearchMenuGroup[];
  readonly businesses: readonly HeadSearchBusiness[];
  /** 업체 화면 플래그다(#1005). */
  readonly firms: boolean;
  readonly onChoose: (option: SearchOption | null) => void;
  /** 닫은 뒤 초점이 돌아갈 `찾기` 단추다. 대화상자를 단추가 아니라 상태(Ctrl K 포함)로 열어 Base UI가 스스로 알지 못한다. */
  readonly returnFocus: React.RefObject<HTMLButtonElement | null>;
}

const optionLabel = (option: SearchOption) => option.label;
const sameOption = (left: SearchOption, right: SearchOption) => left.id === right.id;

export function SearchSheet({
  open,
  onOpenChange,
  menuGroups,
  businesses,
  firms,
  onChoose,
  returnFocus
}: SearchSheetProps) {
  const id = useId();
  const [text, setText] = useState('');
  const search = useHeadSearch(text, firms);
  const placeholder = searchPlaceholder(firms);
  const view = panelView(
    text,
    menuGroups,
    search,
    businesses,
    BUSINESS_CHIPS_TOUCH,
    open ? window.location.pathname : null,
    firms
  );
  const change = (next: boolean) => {
    if (!next) setText('');
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={change}>
      {/* 화면을 다 덮는다. 가운데 작은 대화상자 꼴(위치·폭·둥근 모서리·안쪽 여백)을 이 자리에서만 걷는다. */}
      <DialogContent
        showCloseButton={false}
        finalFocus={returnFocus}
        className='inset-0 top-0 left-0 flex h-dvh max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none bg-panel p-0 text-ink-2 ring-0 sm:max-w-none lg:hidden'
      >
        <DialogTitle className='sr-only'>찾기</DialogTitle>
        <Combobox
          inline
          open={open}
          onOpenChange={change}
          items={view.groups}
          filter={null}
          value={null}
          autoHighlight
          itemToStringLabel={optionLabel}
          isItemEqualToValue={sameOption}
          inputValue={text}
          onInputValueChange={(next, details) => {
            if (details.reason === 'input-change' || details.reason === 'input-clear')
              setText(next);
          }}
          onValueChange={(option: SearchOption | null) => {
            setText('');
            onChoose(option);
          }}
        >
          <div className='flex items-center gap-2 border-b border-line px-3 py-2.5'>
            <div className='flex h-11 min-w-0 flex-1 items-center gap-2 rounded-control bg-panel px-3 ring-2 ring-ring ring-inset'>
              <Icons.search aria-hidden className='size-4 shrink-0 text-ink-2' />
              <label htmlFor={`${id}-q`} className='sr-only'>
                {placeholder}
              </label>
              <ComboboxInput
                id={`${id}-q`}
                autoFocus
                placeholder={placeholder}
                maxLength={headSearchMaxLength}
                autoComplete='off'
                spellCheck={false}
                className='h-full min-w-0 rounded-none border-0 bg-transparent px-0 text-label text-ink-1 placeholder:text-ink-3 focus-visible:ring-0'
              />
            </div>
            <DialogClose className='pressable h-11 shrink-0 rounded-control px-2 text-label font-semibold text-ink-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'>
              닫기
            </DialogClose>
          </div>
          <div className='min-h-0 flex-1 overflow-y-auto overscroll-contain'>
            <SearchPanelBody view={view} text={text} touch />
          </div>
        </Combobox>
      </DialogContent>
    </Dialog>
  );
}
