/** @module 책임: 펼친 지난 낙찰 머리의 고르는 줄 — 날짜순과 공고 비교, 볼 공고, 세로축, 선으로 잇기 — 을 잇는다. */
'use client';

import { useId } from 'react';

import { Switch } from '@/shared/ui/switch';

import { BoardSegments } from '@/app/(workspace)/auctions/[auctionId]/_components/board-segments';
import { ItemPicker } from '@/app/(workspace)/auctions/[auctionId]/_components/item-picker';
import { hasItem } from '@/app/(workspace)/auctions/[auctionId]/_utils/item-pick';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { formatCount } from '@/shared/lib/number-format';
import type { PastPicks } from '../hooks/use-past-view';
import { RECENT_COUNT, toCompare, type PastView } from '../utils/past-view';
import { ComparePicker } from './compare-picker';
import { RecentPick } from './recent-pick';

const MODES = [
  { value: 'time', text: '날짜순' },
  { value: 'compare', text: '공고 비교' }
] as const;
const AXES = [
  { value: 'rate', text: '낙찰률' },
  { value: 'offset', text: '하한과 차이' }
] as const;

export function PastTools({
  view,
  change,
  all,
  timed,
  compared,
  active,
  firstItems
}: Pick<PastPicks, 'view' | 'change'> & {
  readonly all: readonly Round[];
  /** 날짜순에서 고른 품목의 공고다. */
  readonly timed: readonly Round[];
  readonly compared: readonly string[];
  readonly active: string | null;
  readonly firstItems: PastView['items'];
}) {
  const joinId = useId();
  const countOf = (items: PastView['items']) => all.filter((round) => hasItem(round, items)).length;
  const total = countOf(view.items);
  return (
    <div data-slot='past-tools'>
      <BoardSegments
        label='보기'
        value={view.mode}
        options={MODES}
        onPick={(mode) =>
          change(mode === 'compare' ? toCompare(view, timed, active) : { mode: 'time' })
        }
      />
      {view.mode === 'compare' ? (
        <ComparePicker
          all={all}
          compared={compared}
          onPick={(next) => change({ compared: next })}
        />
      ) : (
        <ItemPicker
          countOf={(item) => countOf(item === null ? [] : [item])}
          items={view.items}
          amount={
            view.recent && total > RECENT_COUNT ? `최근 ${RECENT_COUNT}건` : formatCount(total)
          }
          note='이 학교 최근 2년 낙찰'
          onItems={(items) => change({ items })}
          onReset={() => change({ items: firstItems, recent: true })}
        >
          <RecentPick
            recent={view.recent}
            total={total}
            onRecent={(recent) => change({ recent })}
          />
        </ItemPicker>
      )}
      <BoardSegments
        label='세로축'
        value={view.offset ? 'offset' : 'rate'}
        options={AXES}
        onPick={(axis) => change({ offset: axis === 'offset' })}
      />
      <label
        htmlFor={joinId}
        className='flex h-10.5 shrink-0 cursor-pointer items-center gap-2 px-1 text-label font-semibold text-tile-ink'
      >
        <Switch
          id={joinId}
          checked={view.joined}
          onCheckedChange={(joined) => change({ joined })}
        />
        <span className='max-md:sr-only'>선으로 잇기</span>
      </label>
    </div>
  );
}
