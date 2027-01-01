/** @module 책임: 펼친 지난 낙찰 머리의 고르는 줄 — 날짜순과 공고 비교, 볼 공고, 세로축, 선으로 잇기 — 을 잇는다. */
'use client';

import { memo, useId } from 'react';

import { Switch } from '@/shared/ui/switch';

import { BoardSegments } from '@/app/(workspace)/auctions/[auctionId]/_components/board-segments';
import { ItemPicker } from '@/app/(workspace)/auctions/[auctionId]/_components/item-picker';
import { hasItem } from '@/app/(workspace)/auctions/[auctionId]/_utils/item-pick';
import { formatCount } from '@/shared/lib/number-format';
import type { PastPicks } from '../hooks/use-past-view';
import type { RoundChoices } from '../hooks/use-round-choices';
import { RECENT_COUNT, seesWhole, toCompare, type PastView } from '../utils/past-view';
import { cutNote, wholeCount, type WholeHistory } from '../utils/whole-history';
import { ComparePicker } from './compare-picker';
import { ReachPick } from './reach-pick';

const MODES = [
  { value: 'time', text: '날짜순' },
  { value: 'compare', text: '공고 비교' }
] as const;
const AXES = [
  { value: 'rate', text: '낙찰률' },
  { value: 'offset', text: '하한과의 차이' }
] as const;

export const PastTools = memo(function PastTools({
  view,
  change,
  choices: { awarded, everyAwarded: all, compared, span },
  whole = null,
  openedAt,
  active,
  firstItems
}: Pick<PastPicks, 'view' | 'change'> & {
  readonly choices: RoundChoices;
  /** 전체 기간을 읽은 뒤에만 있다. */
  readonly whole?: WholeHistory | null;
  /** 지금 연 공고의 개찰 시각이다. */
  readonly openedAt: string | null;
  readonly active: string | null;
  readonly firstItems: PastView['items'];
}) {
  const joinId = useId();
  const countOf = (items: PastView['items']) => all.filter((round) => hasItem(round, items)).length;
  const total = countOf(view.items);
  const isWhole = seesWhole(view);
  const texts = {
    few: span.few,
    window: `2년 ${formatCount(total)}`,
    whole: '전체 기간'
  };
  return (
    <div data-slot='past-tools'>
      <BoardSegments
        label='보기'
        value={view.mode}
        options={MODES}
        onPick={(mode) =>
          change(
            mode === 'compare' ? toCompare(view, awarded, { openedAt, active }) : { mode: 'time' }
          )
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
            isWhole
              ? whole === null
                ? texts.whole
                : wholeCount(whole)
              : view.reach === 'few' && total > RECENT_COUNT
                ? span.few
                : formatCount(total)
          }
          // 품목마다의 건수는 읽어 둔 2년에서 센다. 전체 기간에서는 무엇을 센 것인지 밝히고, 2년 안에 없던 품목도 고른다.
          note={isWhole ? `건수는 ${span.period} 기준` : span.period}
          isEmptyPickable={isWhole}
          onItems={(items) => change({ items })}
          onReset={() => change({ items: firstItems, reach: 'few' })}
        >
          <ReachPick
            reach={view.reach}
            texts={texts}
            note={isWhole && whole !== null ? cutNote(whole) : null}
            onReach={(reach) => change({ reach })}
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
        // 전체 기간은 잇는 선을 그리지 않는다. 숨기는 법은 줄이 접히는가에 따라 달라 `past-full.css`가 정한다.
        data-slot='past-join'
        data-idle={isWhole || undefined}
        className='h-10.5 shrink-0 cursor-pointer items-center gap-2 px-1 text-label font-semibold text-tile-ink'
      >
        <Switch
          id={joinId}
          checked={view.joined}
          onCheckedChange={(joined) => change({ joined })}
        />
        선으로 잇기
      </label>
    </div>
  );
});
