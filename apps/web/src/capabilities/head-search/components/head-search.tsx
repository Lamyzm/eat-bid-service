/**
 * @module 책임: 위 머리 찾기 칸 하나와 그 아래 판(PC), 좁은 폭의 `찾기` 단추와 화면 덮는 판을 그리고, 고른 줄의 주소로 옮긴다(#938, #997 안 2).
 *
 * 칸이 유일한 입구다. Ctrl K는 이 칸에 초점만 준다 — 가운데 명령 창은 걷었다. 판의 열림·초점·Esc·방향키는 Base UI Combobox가 소유한다(칸에
 * 초점이 남은 채 목록을 고르는 콤보박스라 Popover를 겹치면 초점과 Esc의 주인이 둘이 된다). cmdk는 칸의 `aria-expanded`를 늘 참으로 박아 닫힌
 * 칸을 열린 것으로 읽혀 쓰지 않았다.
 */
'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';

import { Combobox, ComboboxContent, ComboboxInput } from '@/shared/ui/combobox';
import { atLeastQuery } from '@/shared/lib/breakpoints';
import { Icons } from '@/shared/ui/icons';

import { headSearchMaxLength, useHeadSearch } from '../hooks/use-head-search';
import { useSearchShortcut } from '../hooks/use-search-shortcut';
import { panelView, searchPlaceholder } from '../utils/panel-view';
import type {
  HeadSearchBusiness,
  HeadSearchMenuGroup,
  SearchOption
} from '../utils/search-options';
import { SearchKeys } from './search-keys';
import { SearchPanelBody } from './search-panel-body';
import { SearchSheet } from './search-sheet';

const optionLabel = (option: SearchOption) => option.label;
const sameOption = (left: SearchOption, right: SearchOption) => left.id === right.id;

export function HeadSearch({
  menuGroups,
  businesses = [],
  firms = false
}: {
  readonly menuGroups: readonly HeadSearchMenuGroup[];
  /** 계정의 사업장이다. 둘 이상이면 빈 칸 판 맨 아래에 `내 사업장` 줄을 둔다. */
  readonly businesses?: readonly HeadSearchBusiness[];
  /** 업체 화면 플래그다(#1005). 켜졌을 때만 업체 묶음을 청하고 칸 이름에 업체를 더한다. */
  readonly firms?: boolean;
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
  const search = useHeadSearch(text, firms);
  const placeholder = searchPlaceholder(firms);
  // 지금 화면 탭은 판이 열려 있을 때만 읽는다. 머리는 static shell이라 렌더 중 주소 hook을 쓰면 dynamic 경계로 끌려간다(ADR 0028).
  const pathname = open ? window.location.pathname : null;
  const view = panelView(text, menuGroups, search, businesses, undefined, pathname, firms);

  // 판을 연 채 창을 1024 위로 넓히면 판은 CSS로 숨는데 대화상자는 남아 화면을 막는다. 그 폭에서는 닫는다.
  useEffect(() => {
    const wide = window.matchMedia(atLeastQuery('lg'));
    const close = () => {
      if (wide.matches) setSheetOpen(false);
    };
    wide.addEventListener('change', close);
    return () => wide.removeEventListener('change', close);
  }, []);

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
            {placeholder}
          </label>
          <ComboboxInput
            ref={input}
            id={`${id}-q`}
            placeholder={placeholder}
            maxLength={headSearchMaxLength}
            autoComplete='off'
            spellCheck={false}
            aria-keyshortcuts='Control+K Meta+K'
            onFocus={() => setOpen(true)}
            onKeyDown={(event) => {
              // 한글을 조합하는 중의 Esc는 조합을 끝낼 뿐 칸을 떠나지 않는다.
              if (
                event.key !== 'Escape' ||
                open ||
                event.nativeEvent.isComposing ||
                event.defaultPrevented
              )
                return;
              const target = returnTo.current;
              returnTo.current = null;
              if (target !== null && target.isConnected) target.focus();
              else input.current?.blur();
            }}
            className='h-full min-w-0 rounded-none border-0 bg-transparent px-0 text-label text-ink-1 placeholder:text-ink-3 focus-visible:ring-0'
          />
        </div>
        {/* 판은 칸 바로 아래, 칸 오른쪽 끝에 맞춰 연다(폭 560). 높이는 화면 남은 높이까지이고 그 안에서 줄이 넘친다. */}
        <ComboboxContent
          anchor={box}
          align='end'
          sideOffset={4}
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
        businesses={businesses}
        firms={firms}
        onChoose={choose}
        returnFocus={sheetTrigger}
      />
    </>
  );
}
