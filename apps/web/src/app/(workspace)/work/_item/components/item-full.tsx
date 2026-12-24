/** @module 책임: 펼친 `품목` — 왼쪽 여러 개를 함께 고르는 품목 막대, 오른쪽 그 조건의 이른 공고 — 를 잇는다. 고른 품목은 바로 목록의 조건이 되고 주소에만 남는다. */
'use client';

import type { CSSProperties } from 'react';
import type { AuctionItemAtom } from '@eatbid/contracts/api/v1/auctions';

import { formatCount, groupDigits } from '@/shared/lib/number-format';
import { ReadFailure } from '@/shared/ui/empty-state';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';
import { Skeleton } from '@/shared/ui/skeleton';
import { Toggle } from '@/shared/ui/toggle';

import { NoNotices } from '@/app/(workspace)/work/_components/no-notices';
import { ReadFull, Refreshing } from '@/app/(workspace)/work/_components/read-face';
import { SheetFoot } from '@/app/(workspace)/work/_components/show-notices';
import { useNoticeList } from '@/app/(workspace)/work/_hooks/use-notice-list';
import { useNoticeSearch } from '@/app/(workspace)/work/_hooks/use-notice-search';
import { useNoticeSummary } from '@/app/(workspace)/work/_hooks/use-notice-summary';
import type { NoticeSummary } from '@/app/(workspace)/work/_utils/notice-summary';
import { itemChange } from '@/app/(workspace)/work/_utils/notice-change';
import { itemBars, itemFaceName, unknownBar } from '../utils/present-items';
import { soonNotices } from '../utils/present-soon';
import './item.css';

export default function ItemFull() {
  const state = useNoticeSummary();
  return (
    <ReadFull state={state}>
      {(summary, refreshing) => (
        <TileFull>
          <Refreshing active={refreshing}>
            <TileSide description='여러 개를 함께 고를 수 있어요'>
              <ItemBars summary={summary} />
            </TileSide>
          </Refreshing>
          <TileSheet
            title={
              <>
                {summary.filter.search.item.length === 0
                  ? '전체 품목'
                  : itemFaceName(summary.filter.search.item)}{' '}
                <span className='tabular-nums'>{formatCount(summary.total)}</span>
              </>
            }
            description='마감이 빠른 공고부터 보여드려요'
          >
            <SoonNotices />
            <SheetFoot />
          </TileSheet>
        </TileFull>
      )}
    </ReadFull>
  );
}

function ItemBars({ summary }: { readonly summary: NoticeSummary }) {
  const { search, change } = useNoticeSearch();
  const toggle = (item: AuctionItemAtom) => {
    const next = search.item.includes(item)
      ? search.item.filter((other) => other !== item)
      : [...search.item, item];
    change(itemChange(next));
  };
  const unknown = unknownBar(summary.facets, search);
  return (
    <div data-slot='item-buttons' role='group' aria-label='품목 고르기'>
      {itemBars(summary.facets, search.item).map(({ item, count, ratio, picked }) => (
        <ItemButton
          key={item}
          name={item}
          count={count}
          ratio={ratio}
          pressed={picked}
          disabled={count === 0 && !picked}
          onPress={() => toggle(item)}
        />
      ))}
      <ItemButton
        name='품목 미표시'
        count={unknown.count}
        ratio={unknown.ratio}
        pressed={unknown.picked}
        disabled={!unknown.canPick}
        onPress={() => change({ itemUnknown: !search.itemUnknown })}
      />
    </div>
  );
}

function ItemButton({
  name,
  count,
  ratio,
  pressed,
  disabled,
  onPress
}: {
  readonly name: string;
  readonly count: number;
  readonly ratio: number;
  readonly pressed: boolean;
  readonly disabled: boolean;
  readonly onPress: () => void;
}) {
  return (
    <Toggle
      aria-label={`${name} ${formatCount(count)}`}
      pressed={pressed}
      disabled={disabled}
      onPressedChange={onPress}
      style={{ '--ratio': ratio } as CSSProperties}
      className='relative isolate h-auto min-h-9 w-full max-lg:min-h-11 min-w-0 flex-1 justify-between overflow-hidden rounded-control bg-tile-line px-4 text-control font-bold text-tile-ink tabular-nums hover:bg-tile-track hover:text-tile-ink disabled:opacity-100 aria-pressed:bg-brand-weak aria-pressed:text-brand-strong'
    >
      <span>{name}</span>
      <b>{groupDigits(count)}</b>
    </Toggle>
  );
}

function SoonNotices() {
  const state = useNoticeList();
  switch (state.kind) {
    case 'pending':
      return <Skeleton className='h-80 w-full' />;
    case 'failed':
      return <ReadFailure subject={state.subject ?? '공고'} onRetry={state.retry} />;
    case 'ready': {
      const lines = soonNotices(state.value.notices, state.value.today);
      return lines.length === 0 ? (
        <NoNotices />
      ) : (
        <ul data-slot='soon-notices' aria-label='마감이 빠른 공고'>
          {lines.map(({ id, school, subject, areas, amount, closes }) => (
            <li key={id}>
              <strong>{school}</strong>
              <b>{amount}</b>
              <small>
                <span>{subject}</span> <span>{areas}</span>
              </small>
              <small>{closes}</small>
            </li>
          ))}
        </ul>
      );
    }
  }
}
