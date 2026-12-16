/**
 * @module 책임: 위 머리 찾기 칸 하나와 그 아래 판(PC), 좁은 폭의 `찾기` 단추와 화면 덮는 판을 그리고, 고른 줄의 주소로 옮긴다(#938, #997 안 2).
 *
 * 칸이 유일한 입구다. Ctrl K는 이 칸에 초점만 준다 — 가운데 명령 창은 걷었다. 판의 열림·초점·Esc·방향키는 Base UI Combobox가 소유한다(칸에
 * 초점이 남은 채 목록을 고르는 콤보박스라 Popover를 겹치면 초점과 Esc의 주인이 둘이 된다). cmdk는 칸의 `aria-expanded`를 늘 참으로 박아 닫힌
 * 칸을 열린 것으로 읽혀 쓰지 않았다.
 */
'use client';

import { useRouter } from 'next/navigation';
import { useId, useRef, useState } from 'react';

import { Combobox, ComboboxContent, ComboboxInput } from '@/shared/ui/combobox';
import { Icons } from '@/shared/ui/icons';

import { headSearchMaxLength, useHeadSearch } from '../hooks/use-head-search';
import { useSearchShortcut } from '../hooks/use-search-shortcut';
import { panelView } from '../utils/panel-view';
import type { HeadSearchMenuGroup, SearchOption } from '../utils/search-options';
import { SearchKeys } from './search-keys';
import { SearchPanelBody } from './search-panel-body';
import { SearchSheet } from './search-sheet';

/** 칸의 이름이자 빈 칸 안내 글이다. 업체 찾기는 이름 내리기 처리가 들어간 뒤 더한다(#1005). */
export const SEARCH_PLACEHOLDER = '메뉴·학교·지역 찾기';

const optionLabel = (option: SearchOption) => option.label;
const sameOption = (left: SearchOption, right: SearchOption) => left.id === right.id;

export function HeadSearch({
  menuGroups
}: {
  readonly menuGroups: readonly HeadSearchMenuGroup[];
}) {
  const id = useId();
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const sheetTrigger = useRef<HTMLButtonElement>(null);
  // Ctrl K로 칸에 왔을 때 원래 있던 자리다. 판을 닫은 칸에서 Esc를 한 번 더 누르면 그 자리로 돌아간다.
  const returnTo = useRef<HTMLElement | null>(null);
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const search = useHeadSearch(text);
  const view = panelView(text, menuGroups, search);

  useSearchShortcut(() => {
    const field = input.current;
    // 칸이 그려지지 않는 좁은 폭에서는 화면 덮는 판을 연다.
    if (field === null || field.offsetParent === null) {
      setSheetOpen(true);
      return;
    }
    if (document.activeElement !== field && document.activeElement instanceof HTMLElement)
      returnTo.current = document.activeElement;
    field.focus();
    field.select();
    setOpen(true);
  });

  const choose = (option: SearchOption | null) => {
    if (option === null) return;
    setText('');
    setOpen(false);
    setSheetOpen(false);
    returnTo.current = null;
    input.current?.blur();
    router.push(option.href);
  };

  return (
    <>
      <Combobox
        items={view.groups}
        filter={null}
        value={null}
        autoHighlight
        itemToStringLabel={optionLabel}
        isItemEqualToValue={sameOption}
        open={open}
        onOpenChange={setOpen}
        inputValue={text}
        onInputValueChange={(next, details) => {
          // 줄을 고르면 Base UI가 칸을 그 줄 글로 채우려 한다. 칸은 사람이 친 글만 따른다.
          if (details.reason === 'input-change' || details.reason === 'input-clear') setText(next);
        }}
        onValueChange={choose}
      >
        {/* 폭 200·높이 32는 토스증권 머리 검색 칸 실측이다(#971). 1024 아래는 메뉴가 먼저라 칸 대신 `찾기` 단추를 둔다. */}
        <div
          ref={box}
          data-slot='workspace-search'
          className='hidden h-8 w-50 items-center gap-2 rounded-nav bg-press px-3 text-ink-3 focus-within:bg-panel focus-within:ring-2 focus-within:ring-ring focus-within:ring-inset lg:flex'
        >
          <Icons.search aria-hidden className='size-4 shrink-0' />
          <label htmlFor={`${id}-q`} className='sr-only'>
            {SEARCH_PLACEHOLDER}
          </label>
          <ComboboxInput
            ref={input}
            id={`${id}-q`}
            placeholder={SEARCH_PLACEHOLDER}
            maxLength={headSearchMaxLength}
            autoComplete='off'
            aria-keyshortcuts='Control+K Meta+K'
            onFocus={() => setOpen(true)}
            onKeyDown={(event) => {
              if (event.key !== 'Escape' || open) return;
              const target = returnTo.current;
              returnTo.current = null;
              if (target !== null && target.isConnected) target.focus();
              else input.current?.blur();
            }}
            className='h-full min-w-0 rounded-none border-0 bg-transparent px-0 text-body text-ink-1 placeholder:text-ink-3 focus-visible:ring-0'
          />
        </div>
        {/* 판은 칸 바로 아래, 칸 오른쪽 끝에 맞춰 연다(폭 560). 높이는 화면 남은 높이까지이고 그 안에서 줄이 넘친다. */}
        <ComboboxContent
          anchor={box}
          align='end'
          sideOffset={6}
          className='flex w-140 flex-col overflow-hidden rounded-panel bg-panel p-0 text-ink-2 shadow-float ring-0'
        >
          <div className='min-h-0 flex-1 overflow-y-auto overscroll-contain'>
            <SearchPanelBody view={view} text={text} touch={false} />
          </div>
          <SearchKeys />
        </ComboboxContent>
      </Combobox>
      <button
        ref={sheetTrigger}
        type='button'
        onClick={() => setSheetOpen(true)}
        aria-haspopup='dialog'
        className='pressable inline-flex h-9 items-center gap-1.5 rounded-nav bg-press px-3 text-label font-semibold text-ink-1 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset focus-visible:outline-none lg:hidden'
      >
        <Icons.search aria-hidden className='size-4' />
        찾기
      </button>
      <SearchSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        menuGroups={menuGroups}
        onChoose={choose}
        returnFocus={sheetTrigger}
      />
    </>
  );
}
