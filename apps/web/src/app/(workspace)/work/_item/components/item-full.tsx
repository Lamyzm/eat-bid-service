/** @module 책임: 펼친 `품목` — 왼쪽 여러 개를 함께 고르는 품목 막대, 오른쪽 같은 조건의 공고 목록 — 를 잇는다. 고른 품목은 바로 목록의 조건이 되고 주소에만 남는다. */
'use client';

import type { CSSProperties, ReactNode } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { Checkbox } from '@/shared/ui/checkbox';
import { TileFull, TileSide } from '@/shared/ui/expand-board/tile-full';

import { ReadFull, Refreshing } from '@/app/(workspace)/work/_components/read-face';
import { useNoticeSearch } from '@/app/(workspace)/work/_hooks/use-notice-search';
import { useNoticeSummary } from '@/app/(workspace)/work/_hooks/use-notice-summary';
import type { NoticeSummary } from '@/entities/open-notice/utils/notice-summary';
import { toggleItem, toggleItemUnknown } from '@/app/(workspace)/work/_utils/notice-change';
import { NO_ITEM } from '@/app/(workspace)/work/_utils/present-notices';
import { itemBars, unknownBar } from '../utils/present-items';
import './item.css';

export default function ItemFull({ list }: { readonly list: ReactNode }) {
  const state = useNoticeSummary();
  return (
    <ReadFull state={state}>
      {(summary, refreshing) => (
        <TileFull>
          <Refreshing active={refreshing}>
            <TileSide>
              <ItemChecks summary={summary} />
            </TileSide>
          </Refreshing>
          {list}
        </TileFull>
      )}
    </ReadFull>
  );
}

function ItemChecks({ summary }: { readonly summary: NoticeSummary }) {
  const { change } = useNoticeSearch();
  const { items, search } = summary.filter;
  const unknown = unknownBar(summary.facets, items);
  return (
    <div data-slot='item-checks' role='group' aria-label='품목 고르기'>
      {itemBars(summary.facets, items.picked).map(({ item, count, ratio, picked }) => (
        <ItemCheck
          key={item}
          name={item}
          count={count}
          ratio={ratio}
          checked={picked}
          disabled={count === 0 && !picked}
          onChange={() => change(toggleItem(items, item))}
        />
      ))}
      <ItemCheck
        name={NO_ITEM}
        count={unknown.count}
        ratio={unknown.ratio}
        checked={unknown.picked}
        disabled={!unknown.canPick}
        onChange={() => change(toggleItemUnknown(items, search))}
      />
    </div>
  );
}

function ItemCheck({
  name,
  count,
  ratio,
  checked,
  disabled,
  onChange
}: {
  readonly name: string;
  readonly count: number;
  readonly ratio: number;
  readonly checked: boolean;
  readonly disabled: boolean;
  readonly onChange: () => void;
}) {
  return (
    <label data-slot='item-check' data-checked={checked || undefined}>
      <Checkbox
        aria-label={`${name} ${formatCount(count)}`}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onChange}
        className='size-6'
      />
      <span aria-hidden data-slot='item-bar' style={{ '--ratio': ratio } as CSSProperties}>
        <i />
        {name}
      </span>
      <b aria-hidden>{formatCount(count)}</b>
    </label>
  );
}
