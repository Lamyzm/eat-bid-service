/**
 * @module 책임: 머리 찾기 판의 몸 — 위 안내 한 줄, 묶음별 줄(검색어 강조와 오른쪽 작은 글), 아래 상태 한 줄 — 을 그린다. PC 아래 판과 좁은 폭의
 * 화면 덮는 판이 같은 몸을 쓴다.
 */
'use client';

import {
  ComboboxCollection,
  ComboboxGroup,
  ComboboxGroupLabel,
  ComboboxItem,
  ComboboxList
} from '@/shared/ui/combobox';
import { cn } from '@/shared/lib/cn';

import type { PanelView } from '../utils/panel-view';
import { highlightOf, type SearchGroup, type SearchOption } from '../utils/search-options';

function OptionLabel({ label, text }: { readonly label: string; readonly text: string }) {
  const part = highlightOf(label, text);
  if (part === null) return <>{label}</>;
  return (
    <>
      {part.before}
      <span className='text-brand-strong'>{part.hit}</span>
      {part.after}
    </>
  );
}

function GroupLabel({ group }: { readonly group: SearchGroup }) {
  return (
    <ComboboxGroupLabel className='flex gap-1.5 px-3 pt-2 pb-1 text-table font-semibold text-ink-1'>
      {group.value}
      {group.note === undefined ? null : (
        <span className='font-normal text-ink-3'>{group.note}</span>
      )}
    </ComboboxGroupLabel>
  );
}

interface SearchPanelBodyProps {
  readonly view: PanelView;
  readonly text: string;
  /** 좁은 폭의 판은 줄을 44로 키우고 빈 칸 메뉴를 두 칸으로 놓는다 — 손가락으로 누르는 자리다. */
  readonly touch: boolean;
}

export function SearchPanelBody({ view, text, touch }: SearchPanelBodyProps) {
  const grid = view.layout === 'grid';
  return (
    <>
      {view.hint === null ? null : (
        <p className='px-4 pt-3 pb-1 text-table text-ink-3'>{view.hint}</p>
      )}
      <ComboboxList
        className={cn(
          'p-2',
          grid
            ? touch
              ? 'grid grid-cols-2 gap-x-2 gap-y-1'
              : 'grid grid-cols-3 gap-x-2 gap-y-1'
            : 'flex flex-col gap-1',
          view.groups.length === 0 && 'hidden'
        )}
      >
        {(group: SearchGroup) =>
          group.chips === true ? (
            // 내 사업장 줄은 판 폭 전체에 칩으로 잇는다. 방향키는 여전히 한 줄로 오간다.
            <ComboboxGroup
              key={group.value}
              items={[...group.items]}
              className='col-span-full mt-1 border-t border-line pt-1'
            >
              <GroupLabel group={group} />
              <div className='flex flex-wrap gap-1.5 px-3 pb-2'>
                <ComboboxCollection>
                  {(option: SearchOption) => (
                    <ComboboxItem
                      key={option.id}
                      value={option}
                      title={option.label}
                      className={cn(
                        'w-auto max-w-56 rounded-chip px-2 pr-2 text-table font-semibold data-highlighted:ring-2 data-highlighted:ring-ring',
                        touch ? 'h-11' : 'h-7',
                        option.id === 'business:all'
                          ? 'bg-brand-weak text-brand-strong'
                          : 'bg-press text-ink-2'
                      )}
                    >
                      {/* 사업장 이름이 길면 줄을 넘기지 않고 끝을 줄인다. 전체 이름은 title이 말한다. */}
                      <span className='min-w-0 truncate'>{option.label}</span>
                    </ComboboxItem>
                  )}
                </ComboboxCollection>
              </div>
            </ComboboxGroup>
          ) : (
            <ComboboxGroup
              key={group.value}
              items={[...group.items]}
              className={cn(!grid && 'border-t border-line pt-1 first:border-t-0 first:pt-0')}
            >
              <GroupLabel group={group} />
              <ComboboxCollection>
                {(option: SearchOption) => (
                  <ComboboxItem
                    key={option.id}
                    value={option}
                    disabled={option.disabled === true}
                    aria-current={option.current === true ? 'page' : undefined}
                    className={cn(
                      'gap-2 rounded-row px-3 pr-3 text-label font-medium text-ink-2 data-highlighted:bg-press data-highlighted:text-ink-1',
                      option.current === true && 'bg-press text-ink-1',
                      touch ? 'h-11' : 'h-9'
                    )}
                  >
                    {/* 빈 칸의 메뉴 묶음은 시안대로 보통 굵기·옅은 글자이고, 친 글로 찾은 줄만 진하게 세운다. */}
                    <span
                      className={cn(
                        'min-w-0 truncate',
                        grid ? 'font-medium text-ink-2' : 'font-semibold text-ink-1'
                      )}
                    >
                      <OptionLabel label={option.label} text={text} />
                    </span>
                    {option.sub === null ? null : (
                      <span className='ms-auto shrink-0 truncate text-table font-normal text-ink-3'>
                        {option.sub}
                      </span>
                    )}
                  </ComboboxItem>
                )}
              </ComboboxCollection>
            </ComboboxGroup>
          )
        }
      </ComboboxList>
      {/* 상태 한 줄은 늘 같은 자리에 있어 화면 낭독기가 바뀐 글을 읽는다. 비어 있으면 높이를 차지하지 않는다. */}
      <p
        role='status'
        className={cn(
          'px-4 text-table text-ink-3',
          view.status === null ? 'h-0 overflow-hidden' : 'py-3'
        )}
      >
        {view.status}
      </p>
    </>
  );
}
