/**
 * @module 책임: 홈 머리(숫자 셋을 흰 카드 한 장에 세로 구분선으로)와 공고 상세(색조 카드 넷)가 함께 쓰는 숫자 카드 — 3D 그림·이름표·큰 숫자·보조
 * 글·사업장별 숫자 팁 — 와 그 읽는 중·실패 꼴을 같은 높이로 그린다(PDR-0035 결정 2, #1177). 도메인 말(eatbid 표지·기간)은 화면이 이름표로 넘긴다.
 */
'use client';

import Link from 'next/link';
import type { PointerEvent, ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { ReadFailure } from '@/shared/ui/empty-state';
import { Tooltip, TooltipTrigger } from '@/shared/ui/tooltip';

import {
  BreakdownTip,
  FOCUS,
  hasBreakdown,
  StatFigure,
  SubText,
  ValueLine,
  type StatHue,
  type StatItem
} from './stat-card-parts';

export type { StatBreakdownRow, StatHue, StatItem, StatValue } from './stat-card-parts';

interface StatCardsProps {
  /** `joined`는 홈 머리의 흰 카드 한 장(칸 사이 세로 구분선), `tiles`는 공고 상세의 색조 카드 줄(높이 고정)이다. */
  readonly layout: 'joined' | 'tiles';
  readonly items: readonly StatItem[];
  /** 숫자를 읽지 못했을 때다. 칸 자리에 같은 판의 읽기 실패 한 덩이를 둔다(문장은 상태 사전). */
  readonly failure?: { readonly subject: string; readonly onRetry?: () => void };
  readonly className?: string;
}

/**
 * 숫자 줄 높이다. 숫자 줄은 늘 큰 숫자 글자 한 줄(36 × 1.1)이다. 굴러가는 숫자(`FlowNumber`)는 자리 위아래에 투명한 가림 여백을 둬 56 높이를
 * 차지하는데, 그 여백은 줄 위아래로 넘치게 두고 줄은 글자 한 줄만 잡는다 — 시안의 숫자는 보통 글자라 이름표·숫자·보조 글 사이가 이만큼이다.
 * `–`·뼈대도 같은 한 줄이라 읽는 중에서 다 읽음으로 바뀌거나 값이 없다가 생겨도 카드 높이와 보조 글 자리가 움직이지 않는다(CLS 0). 이름이 서는
 * 칸(`직전 낙찰`)만 두 줄까지 자란다 — 그 카드는 높이가 고정이다.
 */
function valueRowClass(item: StatItem): string {
  return cn('flex items-center text-stat', item.value.kind === 'name' ? 'min-h-[1lh]' : 'h-[1lh]');
}

const HUE: Record<StatHue, string> = {
  blue: 'stat-tint-blue',
  violet: 'stat-tint-violet',
  amber: 'stat-tint-amber',
  teal: 'stat-tint-teal'
};

/** 칸 껍데기다. 갈 곳이 있으면 링크(누를 수 있는 판), 팁까지 있으면 그 링크가 팁의 손잡이다. */
function CellShell({
  item,
  className,
  pressClassName,
  onPointerMove,
  children
}: {
  readonly item: StatItem;
  readonly className: string;
  readonly pressClassName: string;
  readonly onPointerMove?: (event: PointerEvent<HTMLElement>) => void;
  readonly children: ReactNode;
}) {
  if (item.href === undefined)
    return (
      <div data-slot='stat-card' className={className} onPointerMove={onPointerMove}>
        {children}
      </div>
    );
  const { href } = item;
  const linkClassName = cn(className, 'cursor-pointer pressable', pressClassName, FOCUS);
  if (!hasBreakdown(item))
    return (
      <Link
        data-slot='stat-card'
        href={href}
        className={linkClassName}
        onPointerMove={onPointerMove}
      >
        {children}
      </Link>
    );
  return (
    <Tooltip>
      <TooltipTrigger
        data-slot='stat-card'
        render={({ children: content, ...props }) => (
          <Link {...props} href={href}>
            {content}
          </Link>
        )}
        className={linkClassName}
        onPointerMove={onPointerMove}
      >
        {children}
      </TooltipTrigger>
      <BreakdownTip rows={item.breakdown ?? []} />
    </Tooltip>
  );
}

/** 마우스를 따라가는 옅은 빛의 자리(시안 마감 패스 `.kpi .spot`)를 칸에 적는다. 빛은 CSS가 그리고 여기서는 좌표만 준다. */
function followPointer(event: PointerEvent<HTMLElement>) {
  const box = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty('--spot-x', `${event.clientX - box.left}px`);
  event.currentTarget.style.setProperty('--spot-y', `${event.clientY - box.top}px`);
}

/**
 * 공고 상세 색조 카드(시안 `.dv .kpi`): 높이 150 고정, 안쪽 24, 3D 그림 76은 오른쪽 위에 떠 있고 이름표는 그림을 피해 오른쪽을 비운다. 숫자는
 * 이름표 바로 아래, 보조 글은 그 아래다. 올리면 1px 뜨고 마우스를 따라 옅은 빛이 돈다.
 */
function Tile({ item }: { readonly item: StatItem }) {
  return (
    <CellShell
      item={item}
      className={cn(
        'group/stat relative isolate h-stat-tile overflow-hidden rounded-summary border p-6 lift',
        HUE[item.hue]
      )}
      pressClassName='hover:shadow-lift'
      onPointerMove={followPointer}
    >
      <span
        aria-hidden
        className='pointer-events-none absolute inset-0 stat-spot opacity-0 transition-opacity duration-[var(--motion-duration-panel)] group-hover/stat:opacity-100'
      />
      <span className='absolute top-3.5 right-4.5 stat-figure-glow'>
        <StatFigure figure={item.figure} size={76} />
      </span>
      <span className='relative grid content-start gap-1'>
        <span className='pr-22 text-label font-medium text-ink-2'>{item.label}</span>
        <span className={valueRowClass(item)}>
          <ValueLine item={item} size='tile' />
        </span>
        <SubText item={item} className='line-clamp-2' />
      </span>
    </CellShell>
  );
}

/**
 * 홈 머리 숫자 셋(시안 `.ah-list .rows3`): 흰 카드 한 장 안에 칸마다 3D 그림 44(왼쪽)와 이름표·숫자·보조 글(오른쪽)을 두고 칸 사이를 세로 선으로
 * 나눈다. 넓은 폭에서는 칸들이 줄 높이를 함께 써서(subgrid) 이름표가 두 줄로 꺾인 칸이 있어도 숫자가 한 줄에 서고, 이름표는 줄 바닥에 붙어
 * 늘 숫자 바로 위에 있다(시안 1366은 셋째 칸 숫자만 한 줄 내려앉았다). 보조 글은 두 줄 자리를 늘 잡아 읽는 중과 다 읽은 뒤의 카드 높이가 같다.
 */
function JoinedCell({ item, index }: { readonly item: StatItem; readonly index: number }) {
  return (
    <CellShell
      item={item}
      className={cn(
        'grid grid-cols-[44px_minmax(0,1fr)] content-start gap-x-3.5 gap-y-1 px-5 py-1 md:row-span-3 md:grid-rows-subgrid',
        index > 0 && 'border-t border-line pt-4 md:border-t-0 md:border-l md:pt-1'
      )}
      pressClassName='rounded-row hover:bg-press'
    >
      <span className='row-span-3 mt-0.5 stat-figure-shade md:row-span-2 md:mt-0 md:self-center'>
        <StatFigure figure={item.figure} size={44} />
      </span>
      <span className='col-start-2 text-control font-medium text-ink-2 md:self-end'>{item.label}</span>
      <span className={cn('col-start-2', valueRowClass(item))}>
        <ValueLine item={item} size='stat' />
      </span>
      <SubText item={item} className='col-start-2 line-clamp-2 min-h-[2lh]' />
    </CellShell>
  );
}

export function StatCards({ layout, items, failure, className }: StatCardsProps) {
  if (layout === 'tiles')
    return (
      <div
        data-slot='stat-cards'
        data-layout='tiles'
        className={cn('grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4', className)}
      >
        {failure === undefined ? (
          items.map((item) => <Tile key={item.key} item={item} />)
        ) : (
          <div className='col-span-full flex h-stat-tile items-center rounded-summary bg-panel px-1 shadow-panel'>
            <ReadFailure subject={failure.subject} onRetry={failure.onRetry} />
          </div>
        )}
      </div>
    );
  return (
    <div
      data-slot='stat-cards'
      data-layout='joined'
      className={cn(
        'grid gap-y-1 rounded-summary bg-panel px-2 py-5 shadow-panel md:auto-cols-fr md:grid-flow-col md:grid-rows-[auto_auto_auto]',
        className
      )}
    >
      {failure === undefined ? (
        items.map((item, index) => <JoinedCell key={item.key} item={item} index={index} />)
      ) : (
        <ReadFailure subject={failure.subject} onRetry={failure.onRetry} />
      )}
    </div>
  );
}
