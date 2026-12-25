/**
 * @module 책임: 펼친 지역 낙찰률의 왼쪽 열이다. 분석 조건을 늘어놓고, 선택지가 많은 조건(지역, 품목, 날짜)은 같은 자리에서 고르는 판으로 바뀐다. 좁은 화면에서는 모든
 * 조건이 판으로 열린다. 판을 닫으면 초점은 연 단추로 돌아간다.
 */
'use client';

import { memo, useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';

import { Button } from '@/shared/ui/button';
import { TileSide } from '@/shared/ui/expand-board/tile-full';
import { Icons } from '@/shared/ui/icons';

import {
  areaName,
  CONDITION_NAMES,
  type ConditionKey,
  type MarketQuery,
  type RegionCondition
} from '../utils/condition';
import { AreaPanel } from './area-panel';
import { ConditionList } from './condition-list';
import { ItemPanel } from './item-panel';
import { OptionPanel } from './option-panel';
import { PeriodPanel } from './period-panel';

export const ConditionColumn = memo(function ConditionColumn({
  first,
  condition,
  query,
  onChange
}: {
  readonly first: RegionCondition;
  readonly condition: RegionCondition;
  readonly query: MarketQuery;
  readonly onChange: (next: Partial<RegionCondition>) => void;
}) {
  const [panel, setPanel] = useState<ConditionKey | null>(null);
  const [left, setLeft] = useState<ConditionKey | null>(null);
  const close = () => {
    setLeft(panel);
    setPanel(null);
  };
  return (
    <TileSide>
      {panel === null ? (
        <>
          <h2
            data-slot='region-title'
            className='pl-1 text-section leading-snug font-bold tracking-tight max-lg:text-heading'
          >
            {areaName(condition.area)} 낙찰률
          </h2>
          <ConditionList
            first={first}
            condition={condition}
            back={left}
            onOpen={setPanel}
            onChange={onChange}
          />
        </>
      ) : (
        <Panel name={CONDITION_NAMES[panel]} onClose={close}>
          <PanelBody
            panel={panel}
            first={first}
            condition={condition}
            query={query}
            onChange={onChange}
          />
        </Panel>
      )}
    </TileSide>
  );
});

function Panel({
  name,
  onClose,
  children
}: {
  readonly name: string;
  readonly onClose: () => void;
  readonly children: React.ReactNode;
}) {
  const back = useRef<HTMLButtonElement>(null);
  const close = useEffectEvent(onClose);
  useEffect(() => {
    back.current?.focus({ preventScroll: true });
    // 칸은 window까지 온 Esc로 닫힌다. 판이 떠 있으면 판부터 닫히게 먼저 받아 막는다.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing) return;
      event.preventDefault();
      event.stopPropagation();
      close();
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, []);
  return (
    <div data-slot='region-panel' className='flex min-h-0 flex-1 flex-col'>
      <h2 className='-mt-1.5 -ml-2.5 pb-2'>
        <Button
          ref={back}
          variant='ghost'
          interaction='quiet'
          aria-label={`${name} 고르기 끝내고 돌아가기`}
          onClick={onClose}
          className='h-11 gap-1.5 rounded-cta pr-3.5 pl-2 text-section font-bold tracking-tight text-tile-ink max-lg:text-heading hover:bg-tile-line'
        >
          <Icons.chevronLeft aria-hidden className='size-4.5' />
          {name}
        </Button>
      </h2>
      {children}
    </div>
  );
}

function PanelBody({
  panel,
  first,
  condition,
  query,
  onChange
}: {
  readonly panel: ConditionKey;
  readonly first: RegionCondition;
  readonly condition: RegionCondition;
  readonly query: MarketQuery;
  readonly onChange: (next: Partial<RegionCondition>) => void;
}) {
  const setArea = useCallback((area: RegionCondition['area']) => onChange({ area }), [onChange]);
  switch (panel) {
    case 'area':
      return <AreaPanel area={condition.area} query={query} onPick={setArea} />;
    case 'items':
      return (
        <ItemPanel items={condition.items} query={query} onPick={(items) => onChange({ items })} />
      );
    case 'period':
      return <PeriodPanel period={condition.period} onPick={(period) => onChange({ period })} />;
    case 'floorRate':
    case 'bidders':
    case 'amount':
      return <OptionPanel panel={panel} first={first} condition={condition} onChange={onChange} />;
  }
}
