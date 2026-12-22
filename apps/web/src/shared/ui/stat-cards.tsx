/**
 * @module 책임: 홈 머리(숫자 셋을 흰 카드 한 장에 세로 구분선으로)와 공고 상세(색조 카드 넷)가 함께 쓰는 숫자 카드 — 3D 그림·이름표·큰 숫자·보조
 * 글·사업장별 숫자 팁 — 와 그 읽는 중·실패 꼴을 같은 높이로 그린다(PDR-0035 결정 2, #1177). 도메인 말(eatbid 표지·기간)은 화면이 이름표로 넘긴다.
 */
'use client';

import Link from 'next/link';
import type { PointerEvent, ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { Card } from '@/shared/ui/card';
import { ReadFailure } from '@/shared/ui/empty-state';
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
  type StatHue,
  type StatItem
} from './stat-card-parts';

export type { StatBreakdownRow, StatHue, StatItem, StatValue } from './stat-card-parts';

interface StatCardsProps {
  /** `joined`는 홈 머리의 흰 카드 한 장(칸 사이 세로 구분선), `tiles`는 공고 상세의 색조 카드 줄(높이 고정)이다. */
  readonly layout: 'joined' | 'tiles';
  readonly items: readonly StatItem[];
  /**
   * 숫자를 읽지 못했을 때다. 읽는 중 칸을 보이지 않게 그대로 깔아 높이를 잡고, 그 위 가운데에 읽기 실패 한 덩이를 둔다(문장은 상태 사전) — 읽는 중에서
   * 실패로 바뀌어도 카드 높이가 1px도 바뀌지 않는다(CLS 0). 그래서 실패여도 `items`의 이름표·그림 자리는 넘긴다.
   */
  readonly failure?: { readonly subject: string; readonly onRetry?: () => void };
  readonly className?: string;
}

/**
 * 숫자 줄 높이다. 숫자 줄은 늘 큰 숫자 글자 한 줄(36 × 1.1)이다. 굴러가는 숫자(`FlowNumber`)는 자리 위아래에 투명한 가림 여백을 둬 56 높이를
 * 차지하는데, 그 여백은 줄 위아래로 넘치게 두고 줄은 글자 한 줄만 잡는다 — 시안의 숫자는 보통 글자라 이름표·숫자·보조 글 사이가 이만큼이다.
 * `–`·뼈대도 같은 한 줄이라 읽는 중에서 다 읽음으로 바뀌거나 값이 없다가 생겨도 카드 높이와 보조 글 자리가 움직이지 않는다(CLS 0). 이름이 서는
 * 칸(`직전 낙찰`)만 두 줄까지 자란다 — 그 카드는 높이가 고정이다.
 */
/** 실패 때 높이만 잡는 보이지 않는 칸이다. 값을 읽는 중으로 두고 링크·팁을 떼어, 숨은 칸에 초점이 가거나 화면 읽기가 읽을 것이 없다. */
function ghostOf(item: StatItem): StatItem {
  return { ...item, value: { kind: 'loading' }, href: undefined, breakdown: undefined };
}

/**
 * 실패 덩이다. 카드 높이(색조 150·홈 약 175)에는 그림 있는 가운데 덩이(약 186)가 들지 않아 그림 없는 덩이(제목·`다시 시도`)를 카드 가운데에 둔다.
 */
function FailureOverlay({ failure }: { readonly failure: NonNullable<StatCardsProps['failure']> }) {
  return (
    <div className='absolute inset-0 grid place-items-center'>
      <ReadFailure subject={failure.subject} onRetry={failure.onRetry} />
    </div>
  );
}

function valueRowClass(item: StatItem): string {
  return cn('flex items-center text-stat', item.value.kind === 'name' ? 'min-h-[1lh]' : 'h-[1lh]');
}

const HUE: Record<StatHue, string> = {
  blue: 'stat-tint-blue',
  violet: 'stat-tint-violet',
  amber: 'stat-tint-amber',
  teal: 'stat-tint-teal'
};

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
      <Card
        variant='kit'
        data-slot='stat-card'
        className={className}
        onPointerMove={onPointerMove}
      >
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

/**
 * 공고 상세 색조 카드(시안 `.dv .kpi`): 높이 150 고정, 안쪽 24, 3D 그림 76은 오른쪽 위에 떠 있고 이름표는 그림을 피해 오른쪽을 비운다. 숫자는
 * 이름표 바로 아래, 보조 글은 그 아래다. 올리면 1px 뜨고 마우스를 따라 옅은 빛이 돈다.
 */
/** `ghost`는 실패 때 높이만 잡는 보이지 않는 칸이다(`invisible`이라 초점도 받지 않고 화면 읽기도 건너뛴다). */
interface CellProps {
  readonly item: StatItem;
  readonly ghost?: boolean;
}

function Tile({ item, ghost = false }: CellProps) {
  return (
    <CellShell
      item={item}
      card
      className={cn(
        // 부품판 판의 고리 그림자(`shadow-panel`)는 색조 테두리 밖에 회색 선을 하나 더 그려 걷는다.
        'group/stat relative isolate block h-stat-tile overflow-hidden rounded-summary border p-6 shadow-none lift',
        HUE[item.hue],
        ghost && 'invisible'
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
        {/* 높이 150 고정 카드라 보조 글은 한 줄이다 — 두 줄이면 이름표·숫자와 합쳐 안쪽 102를 넘어 아래가 잘린다. */}
        <SubText item={item} tinted className='truncate' />
      </span>
    </CellShell>
  );
}

/**
 * 홈 머리 숫자 셋(시안 `.ah-list .rows3`): 흰 카드 한 장 안에 칸마다 3D 그림 44(왼쪽)와 이름표·숫자·보조 글(오른쪽)을 두고 칸 사이를 세로 선으로
 * 나눈다. 넓은 폭에서는 칸들이 줄 높이를 함께 써서(subgrid) 이름표가 두 줄로 꺾인 칸이 있어도 숫자가 한 줄에 서고, 이름표는 줄 바닥에 붙어
 * 늘 숫자 바로 위에 있다(시안 1366은 셋째 칸 숫자만 한 줄 내려앉았다). 보조 글은 두 줄 자리를 늘 잡아 읽는 중과 다 읽은 뒤의 카드 높이가 같다.
 */
function JoinedCell({ item, index, ghost = false }: CellProps & { readonly index: number }) {
  return (
    <CellShell
      item={item}
      className={cn(
        'grid grid-cols-[44px_minmax(0,1fr)] content-start gap-x-3.5 gap-y-1 px-5 py-1 md:row-span-3 md:grid-rows-subgrid',
        index > 0 && 'border-t border-line pt-4 md:border-t-0 md:border-l md:pt-1',
        ghost && 'invisible'
      )}
      pressClassName='rounded-row hover:bg-press'
    >
      <span className='row-span-3 mt-0.5 self-start stat-figure-shade md:row-span-2'>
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
        className={cn('relative grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4', className)}
      >
        {failure === undefined ? (
          items.map((item) => <Tile key={item.key} item={item} />)
        ) : (
          <>
            {items.map((item) => (
              <Tile key={item.key} item={ghostOf(item)} ghost />
            ))}
            <Card variant='kit' className='absolute inset-0 gap-0 rounded-summary p-0'>
              <FailureOverlay failure={failure} />
            </Card>
          </>
        )}
      </div>
    );
  return (
    <Card
      variant='kit'
      data-slot='stat-cards'
      data-layout='joined'
      className={cn(
        // 부품판 판(`Card variant='kit'`) 위에 칸을 격자로 놓는다. 넓은 폭은 칸마다 세 줄을 함께 쓴다(subgrid).
        'relative grid gap-y-1 rounded-summary px-2 py-5 md:auto-cols-fr md:grid-flow-col md:grid-rows-[auto_auto_auto]',
        className
      )}
    >
      {failure === undefined ? (
        items.map((item, index) => <JoinedCell key={item.key} item={item} index={index} />)
      ) : (
        <>
          {items.map((item, index) => (
            <JoinedCell key={item.key} item={ghostOf(item)} index={index} ghost />
          ))}
          <FailureOverlay failure={failure} />
        </>
      )}
    </Card>
  );
}
