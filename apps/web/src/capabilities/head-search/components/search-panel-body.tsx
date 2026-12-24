/**
 * @module 책임: 머리 찾기 판의 몸을 판 꼴(빈 칸·찾은 결과·결과 없음)마다 그린다(#1326). 무엇을 보일지는 `utils/panel-view`가 정하고, 고르기·방향키는
 * 바깥 Combobox가 맡는다.
 */
'use client';

import type { ReactNode } from 'react';

import { Button } from '@/shared/ui/button';
import {
  ComboboxCollection,
  ComboboxGroup,
  ComboboxGroupLabel,
  ComboboxList
} from '@/shared/ui/combobox';
import { cn } from '@/shared/lib/cn';

import type { HomeView, NoneView, PanelView, ResultsView } from '../utils/panel-view';
import type { SearchGroup, SearchOption, SearchOptionKind } from '../utils/search-options';
import { ChipRow, KindTile, MenuRow, SearchRow } from './search-row';

const GROUP_HEAD = 'flex h-8 items-center gap-1.5 px-3 py-0 text-table font-semibold text-ink-3';

function Group({
  group,
  className,
  bodyClassName,
  hideHead = false,
  children
}: {
  readonly group: SearchGroup;
  readonly className?: string;
  readonly bodyClassName?: string;
  /** 이름을 눈에만 감춘다. 화면 낭독기는 묶음 이름을 읽는다. */
  readonly hideHead?: boolean;
  readonly children: (option: SearchOption) => ReactNode;
}) {
  return (
    <ComboboxGroup items={[...group.items]} className={cn('pb-1.5', className)}>
      <ComboboxGroupLabel className={hideHead ? 'sr-only' : GROUP_HEAD}>
        {group.value}
        {group.note === undefined ? null : <span className='font-normal'>{group.note}</span>}
      </ComboboxGroupLabel>
      <div className={bodyClassName}>
        <ComboboxCollection>{children}</ComboboxCollection>
      </div>
    </ComboboxGroup>
  );
}

const HOW_TO: readonly {
  readonly kind: SearchOptionKind;
  readonly name: string;
  readonly sample: string;
}[] = [
  { kind: 'school', name: '학교', sample: '가온중' },
  { kind: 'firm', name: '업체', sample: '가나푸드' },
  { kind: 'area', name: '지역', sample: '경남 김해' },
  { kind: 'auction', name: '공고번호', sample: '123456' }
];

/** 아직 찾은 것이 없는 사람에게 칠 수 있는 것과 치는 법을 보인다. */
function HowTo({ firms }: { readonly firms: boolean }) {
  return (
    <section aria-label='이렇게 찾아요'>
      <p aria-hidden className={GROUP_HEAD}>
        이렇게 찾아요
      </p>
      <dl>
        {HOW_TO.filter((row) => firms || row.kind !== 'firm').map((row) => (
          <div key={row.kind} className='flex min-h-13 items-center gap-3 px-3'>
            <KindTile kind={row.kind} />
            <dt className='w-18 shrink-0 text-control font-semibold text-ink-1'>{row.name}</dt>
            <dd className='text-label text-ink-3'>예: {row.sample}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/**
 * 빈 칸이다. PC는 왼쪽 최근 찾은 것(없으면 찾는 법)·오른쪽 화면 바로 가기 두 단이고 그 아래 내 사업장이 판 폭을 다 쓴다. 1024 아래는 한 단으로
 * 잇는다. 고르는 목록은 자리를 차지하지 않게(`contents`) 두어, 줄이 아닌 `모두 지우기`와 찾는 법이 목록 밖에 있으면서도 같은 격자에 선다.
 */
function Home({
  view,
  firms,
  onForget
}: {
  readonly view: HomeView;
  readonly firms: boolean;
  readonly onForget: () => void;
}) {
  return (
    <div className='grid grid-cols-1 lg:grid-cols-9 lg:gap-x-3'>
      {view.recent === null ? (
        <div className='lg:col-span-5'>
          <HowTo firms={firms} />
        </div>
      ) : (
        <Button
          variant='ghost'
          size='chip'
          aria-label='최근 찾은 것 모두 지우기'
          onClick={onForget}
          className='z-10 col-start-1 row-start-1 mr-1 h-8 self-start justify-self-end px-2 font-medium text-ink-3 hover:bg-transparent hover:text-ink-1 lg:col-end-6'
        >
          모두 지우기
        </Button>
      )}
      <ComboboxList aria-label='찾기' className='contents'>
        {view.recent === null ? null : (
          <Group group={view.recent} className='col-start-1 row-start-1 lg:col-end-6'>
            {(option) => <SearchRow key={option.id} option={option} text='' />}
          </Group>
        )}
        <Group
          group={view.menu}
          className='lg:col-span-4 lg:border-l lg:border-line lg:pl-3'
          bodyClassName='grid grid-cols-2 lg:grid-cols-1'
        >
          {(option) => <MenuRow key={option.id} option={option} />}
        </Group>
        {view.businesses === null ? null : (
          <Group
            group={view.businesses}
            className='lg:col-span-9'
            bodyClassName='flex flex-wrap gap-1.5 px-3 pb-1.5'
          >
            {(option) => (
              <ChipRow key={option.id} option={option} strong={option.kind === 'more'} />
            )}
          </Group>
        )}
      </ComboboxList>
    </div>
  );
}

function Results({ view, text }: { readonly view: ResultsView; readonly text: string }) {
  return (
    <>
      <ComboboxList aria-label='검색 결과' className={cn(view.groups.length === 0 && 'hidden')}>
        {view.groups.map((group) => (
          <Group key={group.value} group={group} hideHead={group.items[0]?.kind === 'waiting'}>
            {(option) => <SearchRow key={option.id} option={option} text={text} />}
          </Group>
        ))}
      </ComboboxList>
      {view.tip === null ? null : <p className='px-3 py-2 text-table text-ink-3'>{view.tip}</p>}
    </>
  );
}

function None({ view }: { readonly view: NoneView }) {
  return (
    <>
      <div className='px-3 pt-4 pb-3.5'>
        <h3 className='text-heading font-bold wrap-anywhere text-ink-1'>{view.title}</h3>
        <p className='mt-1.5 text-label text-ink-2'>{view.detail}</p>
      </div>
      <ComboboxList
        aria-label='다음 할 일'
        className={cn(view.actions === null && view.recent === null && 'hidden')}
      >
        {view.actions === null ? null : (
          <Group group={view.actions} hideHead bodyClassName='flex flex-wrap gap-2 px-3 pb-3'>
            {(option) => (
              <ChipRow
                key={option.id}
                option={option}
                strong={option.id === view.actions?.items[0]?.id}
              />
            )}
          </Group>
        )}
        {view.recent === null ? null : (
          <Group group={view.recent}>
            {(option) => <SearchRow key={option.id} option={option} text='' />}
          </Group>
        )}
      </ComboboxList>
    </>
  );
}

export function SearchPanelBody({
  view,
  text,
  firms,
  onForget
}: {
  readonly view: PanelView;
  readonly text: string;
  readonly firms: boolean;
  readonly onForget: () => void;
}) {
  switch (view.kind) {
    case 'home':
      return <Home view={view} firms={firms} onForget={onForget} />;
    case 'results':
      return <Results view={view} text={text} />;
    case 'none':
      return <None view={view} />;
  }
}
