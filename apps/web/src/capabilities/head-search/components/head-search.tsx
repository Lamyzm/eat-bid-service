/**
 * @module 책임: 위 머리의 검색 칸과 팔레트(학교·참가제한지역·공고번호 찾기, 최근 본, 모두 보기)를 그리고 고른 줄의 화면으로 보낸다(#321).
 *
 * 1024 이상에서는 메뉴와 계정 사이에 칸이 늘 서 있다. 그보다 좁으면 돋보기 단추 하나만 서고, 누르면 머리 아래 창 폭 전체로 칸과
 * 팔레트가 펼쳐진다 — 683 사이트 창에서 380 칸을 세우면 메뉴가 밀려 사라진다(시안 1e).
 */
'use client';
import { customerStateCopy } from '@eatbid/state-words';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';

import { buildSearchRoute } from '@/routing/search';
import { cn } from '@/shared/lib/cn';
import {
  Combobox,
  ComboboxCollection,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxGroupLabel,
  ComboboxInput,
  ComboboxList
} from '@/shared/ui/combobox';
import { Icons } from '@/shared/ui/icons';
import { Kbd } from '@/shared/ui/kbd';

import {
  directorySearchMaxLength,
  useDirectorySearch,
  type DirectorySearchState
} from '../hooks/use-directory-search';
import { useRecentViews } from '../hooks/use-recent-views';
import { recentGroup, type PaletteGroup, type PaletteItem } from '../utils/palette-groups';
import { PaletteRow } from './palette-row';

const PLACEHOLDER = '학교·지역·공고번호 찾기';

function emptyText(search: DirectorySearchState, typed: string): string {
  switch (search.kind) {
    case 'idle':
      return typed === ''
        ? '학교 이름, 참가제한지역, 공고번호로 찾아요'
        : '두 글자 이상 적어 주세요';
    case 'searching':
      return '찾는 중이에요';
    case 'failed':
      return customerStateCopy('cell.read-failed', { subject: '검색 결과' }).title;
    case 'found':
      return `‘${typed}’에 맞는 학교·지역·공고가 없어요`;
  }
}

/** 글을 적는 자리에서 누른 `/`는 글자다. 그 밖에서 누를 때만 검색 칸으로 간다. */
function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

export function HeadSearch() {
  const id = useId();
  const router = useRouter();
  const wrapper = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  // 좁은 폭에서 돋보기로 펼친 칸이다. 넓은 폭에서는 쓰지 않는다 — 칸이 늘 서 있다.
  const [unfolded, setUnfolded] = useState(false);
  const highlighted = useRef<PaletteItem | undefined>(undefined);
  const typed = text.trim();
  const search = useDirectorySearch(text);
  const { views, remember } = useRecentViews();

  const recent = typed === '' ? recentGroup(views) : null;
  const groups: readonly PaletteGroup[] =
    search.kind === 'found' ? search.groups : recent === null ? [] : [recent];
  const note = groups.find((group) => group.note !== null)?.note ?? null;

  const fold = (returnFocus: boolean) => {
    setOpen(false);
    if (!unfolded) return;
    setUnfolded(false);
    if (returnFocus) opener.current?.focus();
  };

  const go = (item: PaletteItem) => {
    if (item.recent !== null) remember(item.recent);
    setText('');
    fold(false);
    input.current?.blur();
    router.push(item.href);
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key !== '/' ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        isTypingTarget(event.target)
      )
        return;
      event.preventDefault();
      // 칸이 보이지 않는 폭이면 돋보기를 누른 것과 같다. 칸은 펼친 뒤 effect가 초점을 준다.
      if (input.current !== null && input.current.offsetParent !== null) input.current.focus();
      else setUnfolded(true);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (unfolded) input.current?.focus();
  }, [unfolded]);

  return (
    <>
      <button
        ref={opener}
        type='button'
        aria-label={PLACEHOLDER}
        aria-expanded={unfolded}
        aria-controls={`${id}-wrapper`}
        onClick={() => setUnfolded((now) => !now)}
        className='pressable grid size-11 shrink-0 place-items-center rounded-control bg-press text-ink-2 lg:hidden'
      >
        <Icons.search aria-hidden className='size-5' />
      </button>
      <div
        ref={wrapper}
        id={`${id}-wrapper`}
        data-slot='head-search'
        className={cn(
          'lg:relative lg:mx-auto lg:block lg:w-72 lg:shrink-0 xl:w-95',
          // 좁은 폭에서는 머리(sticky라 위치의 기준이다) 바로 아래 창 폭 전체로 펼친다.
          unfolded
            ? 'max-lg:absolute max-lg:inset-x-0 max-lg:top-full max-lg:z-40 max-lg:border-b max-lg:border-line max-lg:bg-panel max-lg:px-4 max-lg:py-3'
            : 'max-lg:hidden'
        )}
      >
        <Combobox<PaletteItem>
          items={groups}
          filter={null}
          value={null}
          open={open}
          onOpenChange={(next, details) => {
            setOpen(next);
            if (!next && (details.reason === 'escape-key' || details.reason === 'outside-press')) {
              fold(details.reason === 'escape-key');
            }
          }}
          autoHighlight
          inputValue={text}
          itemToStringLabel={(item) => item.label}
          isItemEqualToValue={(item, value) => item.key === value.key}
          onItemHighlighted={(item) => {
            highlighted.current = item;
          }}
          onInputValueChange={(next, details) => {
            // 줄을 고르면 Base UI가 칸을 그 줄 글로 채우려 한다. 칸은 사람이 적은 글만 따른다.
            if (details.reason === 'input-change' || details.reason === 'input-clear')
              setText(next);
          }}
          onValueChange={(item) => {
            if (item !== null) go(item);
          }}
        >
          <label
            htmlFor={`${id}-input`}
            className='flex h-11 items-center gap-2 rounded-control bg-press px-3 text-ink-3 focus-within:bg-panel focus-within:ring-2 focus-within:ring-brand'
          >
            <Icons.search aria-hidden className='size-5 shrink-0' />
            <span className='sr-only'>{PLACEHOLDER}</span>
            <ComboboxInput
              ref={input}
              id={`${id}-input`}
              type='search'
              placeholder={PLACEHOLDER}
              maxLength={directorySearchMaxLength}
              autoComplete='off'
              spellCheck={false}
              aria-keyshortcuts='/'
              // 빈 칸에 초점만 와도 최근 본을 연다. 글을 적어야만 열리면 `/`로 온 사람이 다시 볼 곳을 찾지 못한다.
              onFocus={() => setOpen(true)}
              onKeyDown={(event) => {
                if (event.key === 'Escape' && !open) {
                  fold(true);
                  return;
                }
                if (event.key !== 'Enter') return;
                // 적은 글의 답이 아직 오지 않았으면 앞 글의 줄을 열지 않는다. 고를 줄이 없으면 모두 보기 화면으로 간다.
                const stale = search.kind === 'found' && !search.settled;
                if (stale || highlighted.current === undefined || !open) {
                  event.preventBaseUIHandler();
                  event.preventDefault();
                  if (stale || typed.length < 2) return;
                  setText('');
                  fold(false);
                  router.push(buildSearchRoute({ q: typed }));
                }
              }}
              className='h-full min-w-0 flex-1 border-0 bg-transparent p-0 text-body text-foreground shadow-none placeholder:text-ink-3 focus-visible:ring-0 [&::-webkit-search-cancel-button]:hidden'
            />
            {typed === '' ? (
              <Kbd
                aria-hidden
                className='h-5.5 border border-line bg-panel px-1.5 text-label text-ink-2 max-lg:hidden'
              >
                /
              </Kbd>
            ) : (
              <button
                type='button'
                aria-label='지우기'
                onClick={() => {
                  setText('');
                  input.current?.focus();
                }}
                className='pressable grid size-6 shrink-0 place-items-center rounded-full bg-line text-ink-2'
              >
                <Icons.close aria-hidden className='size-3.5' />
              </button>
            )}
          </label>
          <ComboboxContent
            anchor={wrapper}
            sideOffset={8}
            className='flex w-165 max-w-(--available-width) flex-col overflow-hidden rounded-panel bg-panel p-0 text-body text-foreground shadow-float ring-0 max-lg:w-(--anchor-width) max-lg:rounded-none max-lg:rounded-b-panel'
          >
            {groups.length === 0 ? (
              <ComboboxEmpty className='px-5 py-4 text-start text-body text-ink-2'>
                {emptyText(search, typed)}
              </ComboboxEmpty>
            ) : null}
            <ComboboxList
              aria-label={typed === '' ? '최근 본' : `${typed} 검색 결과`}
              className='max-h-125 overflow-y-auto py-2 max-lg:max-h-(--available-height)'
            >
              {(group: PaletteGroup) => (
                <ComboboxGroup
                  key={group.key}
                  items={group.items}
                  className='px-2 pb-2 not-first:border-t not-first:border-line not-first:pt-2'
                >
                  <ComboboxGroupLabel className='flex h-9 items-center px-3 text-label font-bold text-ink-2'>
                    {group.heading}
                  </ComboboxGroupLabel>
                  <ComboboxCollection>
                    {(item: PaletteItem) => <PaletteRow key={item.key} item={item} query={typed} />}
                  </ComboboxCollection>
                </ComboboxGroup>
              )}
            </ComboboxList>
            <div className='flex h-11 shrink-0 items-center gap-4 border-t border-line bg-surface px-5 text-label text-ink-3'>
              <span aria-hidden className='inline-flex items-center gap-1.5 max-lg:hidden'>
                <Kbd>↑</Kbd>
                <Kbd>↓</Kbd> 옮기기
              </span>
              <span aria-hidden className='inline-flex items-center gap-1.5 max-lg:hidden'>
                <Kbd>Enter</Kbd> 열기
              </span>
              <span aria-hidden className='inline-flex items-center gap-1.5 max-lg:hidden'>
                <Kbd>Esc</Kbd> 닫기
              </span>
              {note === null ? null : <span className='ms-auto'>{note}</span>}
            </div>
          </ComboboxContent>
        </Combobox>
      </div>
    </>
  );
}
