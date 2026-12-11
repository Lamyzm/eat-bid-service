/**
 * @module 책임: 위 머리의 검색 칸과 팔레트(학교·참가제한지역·공고번호 찾기, 최근 본, 모두 보기)를 그리고 고른 줄의 화면으로 보낸다(#321).
 *
 * 1024 이상에서는 메뉴와 계정 사이에 칸이 늘 서 있다. 그보다 좁으면 돋보기 단추 하나만 서고, 누르면 머리 아래 창 폭 전체로 칸과
 * 팔레트가 펼쳐진다 — 683 사이트 창에서 380 칸을 세우면 메뉴가 밀려 사라진다(시안 1e).
 */
'use client';
import { customerStateCopy } from '@eatbid/state-words';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useId, useRef, useState } from 'react';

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
import { useSlashShortcut } from '../hooks/use-slash-shortcut';
import { useWideHeader } from '../hooks/use-wide-header';
import { recentGroup, type PaletteGroup, type PaletteItem } from '../utils/palette-groups';
import { PaletteFooter } from './palette-footer';
import { PaletteRow } from './palette-row';

const PLACEHOLDER = '학교·지역·공고번호 찾기';

function emptyText(search: DirectorySearchState, typed: string): string {
  switch (search.kind) {
    case 'idle':
      return typed === '' ? '학교 이름, 지역, 공고번호로 찾아보세요' : '두 글자 이상 입력해 주세요';
    case 'searching':
      return '찾고 있어요';
    case 'failed':
      return customerStateCopy('cell.read-failed', { subject: '검색 결과' }).title;
    case 'found':
      return `‘${typed}’ 검색 결과가 없어요`;
  }
}

/**
 * 검색 화면에 있으면 칸에 그 검색어를 채운다. 새로고침이나 받은 링크로 들어와도 무엇을 찾은 화면인지 칸이 말한다(시안 1d). 화면을
 * 떠나면 비운다. 주소를 읽으므로 셸의 정적 부분을 끌어들이지 않게 자기 Suspense 안에 선다(ADR 0028).
 */
function SearchPageQuery({ onQuery }: { readonly onQuery: (q: string) => void }) {
  const pathname = usePathname();
  const q = useSearchParams().get('q');
  useEffect(() => {
    onQuery(pathname === '/search' ? (q ?? '') : '');
  }, [pathname, q, onQuery]);
  return null;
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
  // 폭 경계를 넘으면 팔레트가 기대던 칸이 숨거나 자리를 바꾼다. 열린 채 두면 기준을 잃고 구석에 찌그러진다.
  const wide = useWideHeader(() => {
    setOpen(false);
    setUnfolded(false);
  });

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

  // 칸이 보이지 않는 폭이면 돋보기를 누른 것과 같다. 칸은 펼친 뒤 effect가 초점을 준다.
  useSlashShortcut(() => {
    if (input.current !== null && input.current.offsetParent !== null) input.current.focus();
    else setUnfolded(true);
  });

  useEffect(() => {
    if (unfolded) input.current?.focus();
  }, [unfolded]);

  return (
    <>
      <Suspense fallback={null}>
        <SearchPageQuery onQuery={setText} />
      </Suspense>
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
          // 1024~1279에서 운영자 메뉴가 붙으면 칸이 줄어 메뉴를 밀어내지 않는다.
          'lg:relative lg:mx-auto lg:block lg:w-72 lg:min-w-48 lg:shrink xl:w-95',
          // 좁은 폭에서는 머리(sticky라 위치의 기준이다) 바로 아래 창 폭 전체로 펼친다.
          unfolded
            ? 'max-lg:absolute max-lg:inset-x-0 max-lg:top-full max-lg:z-40 max-lg:bg-panel max-lg:px-4 max-lg:py-3'
            : 'max-lg:hidden'
        )}
      >
        <Combobox<PaletteItem>
          items={groups}
          filter={null}
          value={null}
          open={open}
          onOpenChange={(next, details) => {
            if (!next && details.reason === 'outside-press') {
              // Base UI는 바깥 누름을 mousedown에서 판정한다. 칸 띠 안(지우기 단추)을 누른 것은 바깥이 아니다 — 접으면 click이
              // 숨은 단추에 닿지 않는다. 돋보기는 팔레트만 닫고 띠는 그 click이 접는다 — 여기서 접으면 click이 다시 편다.
              const target = details.event.target;
              if (target instanceof Node && wrapper.current?.contains(target)) return;
              setOpen(false);
              if (target instanceof Node && opener.current?.contains(target)) return;
              fold(false);
              return;
            }
            setOpen(next);
            if (!next && details.reason === 'escape-key') fold(true);
          }}
          autoHighlight
          inputValue={text}
          itemToStringLabel={(item) => item.label}
          isItemEqualToValue={(item, value) => item.key === value.key}
          onItemHighlighted={(item) => {
            highlighted.current = item;
          }}
          // 칸은 사람이 적은 글만 따른다. 적은 글은 칸의 onChange가, 지우기는 지우기 단추가 받는다. Base UI가 줄을 고르거나 바깥을
          // 눌러 닫을 때 칸을 줄 글이나 빈 글로 바꾸려는 것은 받지 않는다 — 검색 화면에서 칸의 검색어가 사라진다.
          onInputValueChange={() => undefined}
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
              // Base UI는 한글 조합 중에는 입력값 변경을 알리지 않고 조합이 끝나야 알린다. 그러면 `김해`를 치는 동안 검색어가 `김`에
              // 머문다. 칸의 글자는 조합 중에도 그대로 검색어로 받는다.
              onChange={(event) => setText(event.currentTarget.value)}
              onKeyDown={(event) => {
                // 조합을 끝내는 Enter·Esc는 글자 입력의 일부다.
                if (event.nativeEvent.isComposing) return;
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
                  // 칸은 비우지 않는다. 검색 화면에서는 주소의 검색어가 칸을 채운다(SearchPageQuery).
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
                aria-label='검색어 지우기'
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
            // 좁은 폭에서는 칸이 든 머리 아래 면과 이어 붙여 창 폭 한 장으로 보인다(시안 1e).
            sideOffset={wide ? 8 : 0}
            collisionPadding={wide ? 5 : 0}
            className='flex w-165 max-w-(--available-width) flex-col overflow-hidden rounded-panel bg-panel p-0 text-body text-foreground shadow-float ring-0 max-lg:w-(--anchor-width) max-lg:rounded-t-none max-lg:shadow-float'
          >
            {note === null ? null : (
              <p className='px-5 pt-2 text-label text-ink-2 lg:hidden'>{note}</p>
            )}
            {groups.length === 0 ? (
              <ComboboxEmpty className='px-5 py-4 text-start text-body text-ink-2'>
                {emptyText(search, typed)}
              </ComboboxEmpty>
            ) : null}
            <ComboboxList
              aria-label={typed === '' ? '최근 본 항목' : `${typed} 검색 결과`}
              className='min-h-0 flex-1 overflow-y-auto overscroll-contain py-2 lg:max-h-125'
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
            <PaletteFooter note={note} />
          </ComboboxContent>
        </Combobox>
      </div>
    </>
  );
}
