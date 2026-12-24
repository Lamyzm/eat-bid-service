/**
 * @module 책임: 머리 찾기 칸이 여는 판을 그린다(#1326, PDR-0041). 1024부터는 화면 위 가운데의 640×600 판이고 그 아래는 화면을 덮는 판이다. 두 폭이 한
 * 부품이라 연 채로 창 폭을 바꿔도 친 글과 초점이 남는다.
 *
 * 초점 가둠·바깥 누르기·닫은 뒤 초점 자리는 Dialog가, 방향키·고르기는 Combobox가 맡는다. 판의 몸은 열려 있는 동안만 있어 닫으면 친 글이 비워진다.
 */
'use client';

import { useId, useRef, useState } from 'react';

import { Button } from '@/shared/ui/button';
import { Combobox, ComboboxInput } from '@/shared/ui/combobox';
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/shared/ui/dialog';
import { Icons } from '@/shared/ui/icons';

import { useFirstPick } from '../hooks/use-first-pick';
import { headSearchMaxLength, useHeadSearch } from '../hooks/use-head-search';
import { useRecentPlaces } from '../hooks/use-recent-places';
import { groupsOf, panelView, picksFirst, searchTerm, statusOf } from '../utils/panel-view';
import { searchPlaceholder, type SearchHref } from '../utils/search-kinds';
import type {
  HeadSearchBusiness,
  HeadSearchMenuGroup,
  SearchOption
} from '../utils/search-options';
import type { SearchTabKey } from '../utils/search-tabs';
import { SearchKeys } from './search-keys';
import { SearchPanelBody } from './search-panel-body';
import { SearchTabRow } from './search-tab-row';

const optionLabel = (option: SearchOption) => option.label;
const sameOption = (left: SearchOption, right: SearchOption) => left.id === right.id;

interface SearchPanelProps {
  readonly menuGroups: readonly HeadSearchMenuGroup[];
  readonly businesses: readonly HeadSearchBusiness[];
  /** 업체 화면 플래그다(#1005). */
  readonly firms: boolean;
  /** 최근 찾은 것을 나눌 계정이다. 모르면 기록하지 않는다. */
  readonly principalId: string | null;
  readonly onClose: () => void;
  readonly onGo: (href: SearchHref) => void;
}

function SearchPanel({
  menuGroups,
  businesses,
  firms,
  principalId,
  onClose,
  onGo
}: SearchPanelProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [text, setText] = useState('');
  // Base UI가 확정으로 알린 글이다. 조합 중인 글(`text`)을 함께 넘기면 조합이 끝나도 바뀐 값이 없어, 첫 줄을 고르는 일이 다음 방향키 뒤로 밀린다.
  const [settled, setSettled] = useState('');
  const [tab, setTab] = useState<SearchTabKey>('all');
  const term = searchTerm(text);
  const search = useHeadSearch(term, firms);
  const recent = useRecentPlaces(principalId);
  const view = panelView({
    text: term,
    search,
    menus: menuGroups,
    businesses,
    recent: recent.places,
    firms,
    tab,
    pathname: window.location.pathname
  });

  const first = useFirstPick(picksFirst(view), groupsOf(view));

  const toTop = () => {
    if (scroller.current !== null) scroller.current.scrollTop = 0;
  };
  const write = (next: string) => {
    setText(next);
    // 빈 칸에는 탭이 없다. 좁혀 둔 종류가 다음에 칠 글에까지 남으면 일부만 보이는 까닭을 알 수 없다.
    // 결과가 없어 `전체`로 보일 때는 풀지 않는다 — 한글을 치는 중간 글(`김핵`)이 잠깐 비는지에 따라 고른 탭이 남기도 풀리기도 한다.
    if (searchTerm(next).trim() === '') setTab('all');
    toTop();
  };
  const commit = (next: string) => {
    setSettled(next);
    write(next);
  };
  const choose = (option: SearchOption | null) => {
    if (option === null) return;
    if (option.refine !== undefined) {
      commit(option.refine);
      input.current?.focus();
      return;
    }
    if (option.href === null) return;
    if (option.place !== undefined) recent.remember(option.place);
    onGo(option.href);
  };

  return (
    <Combobox
      inline
      open
      onOpenChange={(next, details) => {
        // 줄을 고르면 Base UI가 닫으라고 한다. 다시 찾기(`‘김해’로 다시 찾기`)는 판에 남아야 하므로 고른 뒤 닫을지는 `choose`가 정한다.
        if (!next && details.reason !== 'item-press') onClose();
      }}
      items={first.items}
      filter={null}
      value={null}
      autoHighlight={first.autoHighlight}
      itemToStringLabel={optionLabel}
      isItemEqualToValue={sameOption}
      inputValue={settled}
      onInputValueChange={(next, details) => {
        // 줄을 고르면 Base UI가 칸을 그 줄 글로 채우려 한다. 칸은 사람이 친 글만 따른다.
        if (details.reason === 'input-change' || details.reason === 'input-clear') commit(next);
      }}
      onValueChange={choose}
    >
      <div className='flex shrink-0 items-center gap-2 px-3 pt-3'>
        <div className='flex h-11 min-w-0 flex-1 items-center gap-2 rounded-cta bg-press px-4 text-ink-2'>
          <Icons.search aria-hidden className='size-4 shrink-0' />
          <label htmlFor={`${id}-q`} className='sr-only'>
            {searchPlaceholder(firms)}
          </label>
          <ComboboxInput
            ref={input}
            id={`${id}-q`}
            autoFocus
            onChange={(event) => {
              // Base UI는 한글을 조합하는 동안 친 글을 알리지 않는다. 기다리면 `김해`를 다 쳐도 `해`가 확정될 때까지 결과가 없다.
              if ('isComposing' in event.nativeEvent && event.nativeEvent.isComposing)
                write(event.currentTarget.value);
            }}
            placeholder={searchPlaceholder(firms)}
            maxLength={headSearchMaxLength}
            autoComplete='off'
            spellCheck={false}
            className='h-full min-w-0 rounded-none border-0 bg-transparent px-0 text-subhead font-medium text-ink-1 placeholder:font-normal placeholder:text-ink-3 focus-visible:ring-0'
          />
          {text === '' ? null : (
            <Button
              variant='ghost'
              aria-label='검색어 지우기'
              onClick={() => {
                commit('');
                input.current?.focus();
              }}
              className='relative -mr-2 size-7 rounded-full before:absolute before:-inset-2.25 lg:before:hidden p-0 text-ink-3 hover:bg-panel hover:text-ink-1'
            >
              <Icons.close aria-hidden className='size-4' />
            </Button>
          )}
        </div>
        <DialogClose className='pressable h-11 min-w-11 shrink-0 rounded-cta px-2 text-label font-semibold text-ink-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none lg:hidden'>
          닫기
        </DialogClose>
      </div>
      {view.kind === 'home' || view.tabs.length === 0 ? null : (
        <SearchTabRow
          id={id}
          tabs={view.tabs}
          tab={view.tab}
          onPick={(next) => {
            setTab(next);
            toTop();
          }}
        />
      )}
      <div
        ref={scroller}
        {...(view.kind === 'home' || view.tabs.length === 0
          ? {}
          : { id: `${id}-panel`, role: 'tabpanel', 'aria-labelledby': `${id}-${view.tab}` })}
        className='min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 lg:px-3'
      >
        <SearchPanelBody
          view={view}
          text={term}
          firms={firms}
          onForget={() => {
            recent.forget();
            input.current?.focus();
          }}
        />
      </div>
      {/* 늘 같은 자리에 있어야 화면 낭독기가 바뀐 글을 읽는다. 눈에는 같은 글이 판 안에 보인다. */}
      <p role='status' className='sr-only'>
        {statusOf(view)}
      </p>
      <SearchKeys />
    </Combobox>
  );
}

interface SearchDialogProps extends Omit<SearchPanelProps, 'onClose'> {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  /** 닫은 뒤 초점이 돌아갈 자리다. 단추가 아니라 상태(Ctrl K 포함)로 열어 Dialog가 스스로 알지 못한다. */
  readonly returnTo: () => HTMLElement | null;
}

export function SearchDialog({ open, onOpenChange, returnTo, ...panel }: SearchDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        finalFocus={returnTo}
        // 판이 화면 위쪽에 붙어 뒤 화면과 붙어 보이므로 다른 대화상자보다 짙게 가리고 흐리지 않는다.
        overlayClassName='bg-black/45 supports-backdrop-filter:backdrop-blur-none'
        // 높이는 내용과 상관없이 하나다 — 글자를 칠 때마다 판 아래가 오르내리지 않는다. 화면이 낮으면 위아래 8px만 남긴다.
        className='inset-0 flex h-dvh max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none bg-panel p-0 text-ink-2 ring-0 sm:max-w-none lg:inset-auto lg:top-2 lg:left-1/2 lg:h-[min(--spacing(150),calc(100dvh-(--spacing(4))))] lg:w-160 lg:-translate-x-1/2 lg:rounded-summary lg:shadow-float data-open:slide-in-from-top-1.5 data-open:zoom-in-100 data-closed:zoom-out-100'
      >
        <DialogTitle className='sr-only'>찾기</DialogTitle>
        <SearchPanel {...panel} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
