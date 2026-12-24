/**
 * @module 책임: 분석 조건을 늘어놓는다. 지역과 품목은 판을 여는 줄, 나머지는 한 번에 누르는 단추 줄이고, 자리가 없는 좁은 화면에서는 여섯 조건이 모두 판을 여는 줄이다.
 * 처음과 다른 조건이 있으면 몇 개인지와 되돌리는 단추가 선다.
 */
'use client';

import { useEffect, useRef, type ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';

import { BoardSegments } from '@/app/(workspace)/auctions/[auctionId]/_components/board-segments';
import { choicesOf, type ChoiceKey } from '../utils/choices';
import {
  changedCount,
  CONDITION_KEYS,
  CONDITION_NAMES,
  conditionText,
  isChanged,
  RECENTS,
  type ConditionKey,
  type RegionCondition
} from '../utils/condition';

/** 같은 조건의 단추가 넓은 화면용과 좁은 화면용으로 둘이라 보이는 쪽을 고른다. */
function focusCondition(list: HTMLElement | null, key: ConditionKey): void {
  Array.from(list?.querySelectorAll<HTMLElement>(`[data-condition='${key}']`) ?? [])
    .find((button) => button.getClientRects().length > 0)
    ?.focus({ preventScroll: true });
}

export function ConditionList({
  first,
  condition,
  back,
  onOpen,
  onChange
}: {
  readonly first: RegionCondition;
  readonly condition: RegionCondition;
  /** 방금 닫은 판이다. 그 판을 연 단추로 초점을 돌린다. */
  readonly back: ConditionKey | null;
  readonly onOpen: (key: ConditionKey) => void;
  readonly onChange: (next: Partial<RegionCondition>) => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (back === null) return;
    focusCondition(list.current, back);
  }, [back]);
  const changed = changedCount(condition, first);
  const { period } = condition;
  const days = typeof period !== 'string';
  return (
    <div
      ref={list}
      className='flex min-h-0 flex-1 flex-col overflow-y-auto pt-3 [scrollbar-width:none]'
    >
      <ul className='grid shrink-0 grid-cols-2 gap-1.5 lg:grid-cols-1'>
        {CONDITION_KEYS.map((key) => (
          <li key={key} className={cn('min-w-0', key !== 'area' && key !== 'items' && 'lg:hidden')}>
            <Button
              variant='ghost'
              interaction='quiet'
              data-condition={key}
              onClick={() => onOpen(key)}
              className='h-11 w-full justify-start gap-2 rounded-cta bg-panel pr-2 pl-3.5 text-control text-ink-1 hover:bg-press max-lg:gap-1 max-lg:pr-1.5 max-lg:pl-2.5 max-lg:text-table'
            >
              <span className='shrink-0 text-label font-semibold text-ink-2 max-lg:text-table'>
                {CONDITION_NAMES[key]}
              </span>
              <b
                className={cn(
                  'min-w-0 flex-1 truncate text-right font-bold tabular-nums',
                  isChanged(condition, first, key) && 'text-brand-strong'
                )}
              >
                {conditionText(condition, key)}
              </b>
              <Icons.chevronRight aria-hidden className='size-4 shrink-0 text-ink-3' />
            </Button>
          </li>
        ))}
      </ul>
      <div className='mt-3 grid shrink-0 gap-3 max-lg:hidden'>
        <Group
          name='기간'
          aside={
            <Button
              variant='ghost'
              interaction='quiet'
              data-condition='period'
              onClick={() => onOpen('period')}
              className={cn(
                '-my-1.5 h-9 gap-0.5 rounded-row pr-0.5 pl-2 text-table font-bold text-tile-ink tabular-nums hover:bg-tile-line',
                days && 'text-brand-strong'
              )}
            >
              {days ? conditionText(condition, 'period') : '날짜 고르기'}
              <Icons.chevronRight aria-hidden className='size-4' />
            </Button>
          }
        >
          <BoardSegments
            tone='brand'
            label='기간'
            value={days ? null : period}
            options={RECENTS}
            onPick={(next) => onChange({ period: next })}
          />
        </Group>
        <Choice keyName='floorRate' inline {...{ condition, first, onChange }} />
        <Choice keyName='bidders' {...{ condition, first, onChange }} />
        <Choice keyName='amount' inline {...{ condition, first, onChange }} />
      </div>
      <p className='mt-auto flex h-10 shrink-0 items-center justify-between pl-1 text-label font-semibold'>
        {changed === 0 ? null : (
          <>
            적용한 조건 {changed}개
            <Button
              variant='ghost'
              interaction='quiet'
              onClick={() => {
                // 누른 단추가 사라지므로 초점을 첫 조건으로 옮긴다.
                focusCondition(list.current, 'area');
                onChange(first);
              }}
              className='h-9 rounded-control px-2.5 text-label font-bold text-tile-ink underline underline-offset-3 hover:bg-tile-line'
            >
              초기화
            </Button>
          </>
        )}
      </p>
    </div>
  );
}

function Choice({
  keyName,
  inline = false,
  condition,
  first,
  onChange
}: {
  readonly keyName: ChoiceKey;
  readonly inline?: boolean;
  readonly condition: RegionCondition;
  readonly first: RegionCondition;
  readonly onChange: (next: Partial<RegionCondition>) => void;
}) {
  const { options, value, pick } = choicesOf(keyName, condition, first);
  return (
    <Group name={CONDITION_NAMES[keyName]} inline={inline}>
      <BoardSegments
        tone='brand'
        label={CONDITION_NAMES[keyName]}
        value={value}
        options={options}
        onPick={(next) => onChange(pick(next))}
      />
    </Group>
  );
}

function Group({
  name,
  inline = false,
  aside,
  children
}: {
  readonly name: string;
  /** 이름과 단추가 한 줄에 선다. */
  readonly inline?: boolean;
  readonly aside?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <div className={cn(inline && 'flex items-center justify-between gap-2')}>
      <div className='flex min-h-6.5 items-center justify-between pl-1 text-label font-semibold whitespace-nowrap'>
        {name}
        {aside}
      </div>
      {children}
    </div>
  );
}
