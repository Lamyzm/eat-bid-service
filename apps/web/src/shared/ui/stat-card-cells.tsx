/**
 * @module 책임: 숫자 카드의 칸 껍데기 두 꼴 — 공고 상세 색조 카드(뜻 색조·떠 있는 3D 그림·바닥에 붙는 숫자)와 홈 머리 흰 카드 한 칸(줄을 함께 쓰는
 * subgrid) — 과 갈 곳·팁이 있을 때의 링크·손잡이를 그린다. 칸을 늘어놓고 실패를 겹치는 일은 `stat-cards.tsx`가 맡는다(#1177).
 */
'use client';

import Link from 'next/link';
import type { PointerEvent, ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { Card } from '@/shared/ui/card';
import { Tooltip, TooltipTrigger } from '@/shared/ui/tooltip';

import {
  BreakdownText,
  BreakdownTip,
  FOCUS,
  hasBreakdown,
  StatFigure,
  SubText,
  TIP_TRIGGER_PROPS,
  ValueLine,
  type StatItem,
  type StatMeaning
} from './stat-card-parts';

/**
 * 숫자 줄 높이다. 숫자 줄은 늘 큰 숫자 글자 한 줄(36 × 1.1)이다. 굴러가는 숫자(`FlowNumber`)는 자리 위아래에 투명한 가림 여백을 둬 56 높이를
 * 차지하는데, 그 여백은 줄 위아래로 넘치게 두고 줄은 글자 한 줄만 잡는다 — 시안의 숫자는 보통 글자라 이름표·숫자·보조 글 사이가 이만큼이다.
 * `–`·뼈대도 같은 한 줄이라 읽는 중에서 다 읽음으로 바뀌거나 값이 없다가 생겨도 카드 높이와 보조 글 자리가 움직이지 않는다(CLS 0). 이름이 서는
 * 칸(`직전 낙찰`)만 두 줄까지 자란다 — 그 카드 높이는 놓는 자리가 정한다(`cellClassName`).
 */
function valueRowClass(item: StatItem): string {
  return cn('flex items-center text-stat', item.value.kind === 'name' ? 'min-h-[1lh]' : 'h-[1lh]');
}

/** 색조 카드 바탕이다. 뜻이 없는 칸은 흰 판·선 테두리다. */
const TINT: Record<StatMeaning, string> = {
  eatbid: 'stat-tint-eatbid',
  won: 'stat-tint-won',
  mine: 'stat-tint-mine',
  others: 'stat-tint-others'
};

function tintOf(item: StatItem): string {
  return item.meaning === undefined ? 'border-line bg-panel' : TINT[item.meaning];
}

/**
 * 칸 껍데기다. 갈 곳이 있으면 링크(누를 수 있는 판), 팁까지 있으면 그 링크가 팁의 손잡이다. 갈 곳이 없는 색조 카드는 공식 `Card`(부품판 판)
 * 위에 짓는다 — `Card`는 다른 요소로 그려 줄 길이 없어 링크 칸만 Next `Link`에 같은 꼴을 입힌다.
 */
function CellShell({
  item,
  card = false,
  className,
  pressClassName,
  onPointerMove,
  children
}: {
  readonly item: StatItem;
  readonly card?: boolean;
  readonly className: string;
  readonly pressClassName: string;
  readonly onPointerMove?: (event: PointerEvent<HTMLElement>) => void;
  readonly children: ReactNode;
}) {
  if (item.href === undefined && card)
    return (
      <Card variant='kit' data-slot='stat-card' className={className} onPointerMove={onPointerMove}>
        {children}
      </Card>
    );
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
        {...TIP_TRIGGER_PROPS}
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
        <BreakdownText rows={item.breakdown ?? []} />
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

/** `ghost`는 실패 때 높이만 잡는 보이지 않는 칸이다(`invisible`이라 초점도 받지 않고 화면 읽기도 건너뛴다). */
interface CellProps {
  readonly item: StatItem;
  readonly ghost?: boolean;
  readonly className?: string;
}

/**
 * 공고 상세 색조 카드(시안 `.dv .kpi`): 안쪽 24, 3D 그림 76은 오른쪽 위에 떠 있고 이름표는 그림을 피해 오른쪽을 비운다. 올리면 1px 뜨고 마우스를
 * 따라 옅은 빛이 돈다. 높이는 놓는 자리가 정한다(`cellClassName`) — 같은 줄 카드는 가장 긴 카드에 맞춰 함께 늘어난다.
 *
 * 줄은 넷이다 — 이름표(내용만큼)·빈 칸(남는 높이)·숫자·보조 글. 이름표는 위에, 숫자·보조 글은 바닥에 붙어 이름표가 두 줄로 꺾인 카드가 있어도
 * 같은 줄 카드의 숫자 기준선이 한 줄에 선다(홈 머리 셋째 칸이 두 줄이라 숫자가 내려앉던 결함, #1177). 이름표 줄은 내용보다 줄지 않아 숫자와
 * 겹치지 않는다.
 */
export function Tile({ item, ghost = false, className }: CellProps) {
  return (
    <CellShell
      item={item}
      card
      className={cn(
        // 부품판 판의 고리 그림자(`shadow-panel`)는 색조 테두리 밖에 회색 선을 하나 더 그려 걷는다.
        'group/stat relative isolate block h-full min-h-0 overflow-hidden rounded-summary border p-6 shadow-none lift',
        tintOf(item),
        ghost && 'invisible',
        className
      )}
      pressClassName='hover:shadow-lift'
      onPointerMove={followPointer}
    >
      <span
        aria-hidden
        className='pointer-events-none absolute inset-0 stat-spot opacity-0 transition-opacity duration-[var(--motion-duration-panel)] group-hover/stat:opacity-100'
      />
      {item.figure === undefined ? null : (
        <span className='absolute top-3.5 right-4.5 stat-figure-glow'>
          <StatFigure figure={item.figure} size={76} />
        </span>
      )}
      <span className='relative grid h-full grid-rows-[auto_minmax(0,1fr)_auto_auto]'>
        <span
          className={cn(
            'self-start text-label font-medium text-ink-2',
            item.figure !== undefined && 'pr-22'
          )}
        >
          {item.label}
        </span>
        <span className={cn('row-start-3 mt-1', valueRowClass(item))}>
          <ValueLine item={item} size='tile' />
        </span>
        {/* 보조 글은 한 줄이다 — 자리가 높이를 정하는 카드라 두 줄이면 이름표·숫자와 합쳐 넘친 아래가 잘린다. */}
        <SubText
          item={item}
          tinted={item.meaning !== undefined}
          className='row-start-4 mt-1 min-h-[1lh] truncate'
        />
      </span>
    </CellShell>
  );
}

/**
 * 홈 머리 숫자 셋(시안 `.ah-list .rows3`): 흰 카드 한 장 안에 칸마다 3D 그림 44(왼쪽)와 이름표·숫자·보조 글(오른쪽)을 두고 칸 사이를 세로 선으로
 * 나눈다. 넓은 폭에서는 칸들이 줄 높이를 함께 써서(subgrid) 이름표가 두 줄로 꺾인 칸이 있어도 숫자가 한 줄에 서고, 이름표는 줄 바닥에 붙어
 * 늘 숫자 바로 위에 있다(시안 1366은 셋째 칸 숫자만 한 줄 내려앉았다). 보조 글은 두 줄 자리를 늘 잡아 읽는 중과 다 읽은 뒤의 카드 높이가 같다.
 */
export function JoinedCell({
  item,
  index,
  ghost = false,
  className
}: CellProps & { readonly index: number }) {
  const figure = item.figure;
  const text = figure === undefined ? undefined : 'col-start-2';
  return (
    <CellShell
      item={item}
      className={cn(
        'grid content-start gap-x-3.5 gap-y-1 px-5 py-1 md:row-span-3 md:grid-rows-subgrid',
        figure === undefined ? 'grid-cols-1' : 'grid-cols-[44px_minmax(0,1fr)]',
        index > 0 && 'border-t border-line pt-4 md:border-t-0 md:border-l md:pt-1',
        ghost && 'invisible',
        className
      )}
      pressClassName='rounded-row hover:bg-press'
    >
      {figure === undefined ? null : (
        <span className='row-span-3 mt-0.5 self-start stat-figure-shade md:row-span-2'>
          <StatFigure figure={figure} size={44} />
        </span>
      )}
      <span className={cn(text, 'text-control font-medium text-ink-2 md:self-end')}>
        {item.label}
      </span>
      <span className={cn(text, valueRowClass(item))}>
        <ValueLine item={item} size='stat' />
      </span>
      <SubText item={item} className={cn(text, 'line-clamp-2 min-h-[2lh]')} />
    </CellShell>
  );
}
