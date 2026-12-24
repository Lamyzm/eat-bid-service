/** @module 책임: 찾은 결과를 종류로 좁히는 탭 줄을 그린다(#1326). 어떤 탭이 서고 어느 탭을 누를 수 있는지는 `utils/search-tabs`가 정한다. */
'use client';

import { Tabs, TabsList, TabsTrigger } from '@/shared/ui/tabs';

import type { SearchTab, SearchTabKey } from '../utils/search-tabs';

export function SearchTabRow({
  id,
  tabs,
  tab,
  onPick
}: {
  /** 탭과 결과 자리를 잇는 이름의 앞부분이다. 결과 자리는 `<id>-panel`이다. */
  readonly id: string;
  readonly tabs: readonly SearchTab[];
  readonly tab: SearchTabKey;
  readonly onPick: (tab: SearchTabKey) => void;
}) {
  return (
    <Tabs value={tab} onValueChange={(next: SearchTabKey) => onPick(next)}>
      <TabsList
        variant='line'
        aria-label='결과 종류'
        className='h-10! w-full justify-start gap-5 border-b border-line px-6 py-0'
      >
        {tabs.map(({ key, label, empty }) => (
          <TabsTrigger
            key={key}
            value={key}
            id={`${id}-${key}`}
            aria-controls={`${id}-panel`}
            disabled={empty}
            // 누르는 동안 초점을 칸에 남긴다. 탭으로 좁힌 뒤 곧바로 방향키로 고르거나 이어서 친다.
            onMouseDown={(event) => event.preventDefault()}
            className='relative h-10 flex-none before:absolute before:-inset-x-2.5 before:-inset-y-0.5 lg:before:hidden rounded-none border-0 px-0 text-label font-medium text-ink-3 group-data-horizontal/tabs:after:bottom-0 data-active:font-bold data-active:text-ink-1'
          >
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
