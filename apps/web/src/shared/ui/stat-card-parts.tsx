/**
 * @module 책임: 숫자 카드 한 칸 안의 내용 — 값의 꼴(숫자·이름·없음·읽는 중), 3D 그림, 큰 숫자와 보조 글, 사업장별 숫자 팁 — 을 그린다. 칸을 어떻게
 * 늘어놓을지(홈 흰 카드 한 장·공고 상세 색조 카드)는 `stat-cards.tsx`가 정한다(#1177).
 */
'use client';

import type { Route } from 'next';
import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import type { FlowNumberKind } from '@/shared/lib/number-format';
import { FlowNumber } from '@/shared/ui/flow-number';
import { Skeleton } from '@/shared/ui/skeleton';
import { FigureImage, type FigureArt } from '@/shared/ui/state-art';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip';

/**
 * 숫자의 뜻이다(2026-12-23 확정): `eatbid` 청록, `won` 실제 낙찰 호박, `mine` 내 사업장 파랑, `others` 다른 업체 회색. 공고 상세 색조 카드는 이 뜻의
 * 색조를 깔고, eatbid 숫자는 어느 꼴에서나 청록 글자다. 뜻이 없는 칸은 흰 카드·글자 1이다. 색만으로 뜻을 말하지 않으므로 이름표가 함께 말한다.
 */
export type StatMeaning = 'eatbid' | 'won' | 'mine' | 'others';

/**
 * 칸의 값이다. 숫자는 굴러가는 숫자 부품(`FlowNumber`)으로 그리고 표기는 `number-format`이 정한다. `name`은 숫자 자리에 이름이 서는 칸
 * (`직전 낙찰`의 업체 이름)이고, `none`은 값이 없을 때의 `–`, `loading`은 같은 줄 높이의 뼈대다.
 */
export type StatValue =
  | {
      readonly kind: 'number';
      readonly value: `${number}` | number;
      readonly format: FlowNumberKind;
    }
  | { readonly kind: 'name'; readonly text: string }
  | { readonly kind: 'none' }
  | { readonly kind: 'loading' };

/** 사업장별 숫자 한 줄이다. 값은 화면이 `number-format`으로 맞춘 글이다. */
export interface StatBreakdownRow {
  readonly key: string;
  readonly name: string;
  readonly value: string;
}

export interface StatItem {
  readonly key: string;
  /** 이름표다. 숫자 바로 위에 선다. eatbid 표지처럼 도메인 표지가 붙는 칸은 화면이 함께 넘긴다. */
  readonly label: ReactNode;
  readonly value: StatValue;
  /** 숫자 아래 보조 글 한 덩이다(두 줄까지). */
  readonly sub?: string;
  /** 3D 그림이다. 없으면 그림 자리 없이 글이 칸 폭을 다 쓴다. */
  readonly figure?: FigureArt;
  readonly meaning?: StatMeaning;
  /** 사업장별 숫자다. 두 곳 이상일 때만 마우스를 올리거나 초점을 두면 팁으로 보인다. */
  readonly breakdown?: readonly StatBreakdownRow[];
  /** 누르면 갈 곳이다. 있는 칸만 누를 수 있는 판(`pressable`)이 된다. */
  readonly href?: Route;
}

export const FOCUS =
  'outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-brand';

/** 팁이 열리는 숫자의 점선 밑줄(시안 `.kpi[tabindex] b`). 글 흐름 밖에 그려 팁이 있는 칸과 없는 칸의 줄 높이가 같다. */
const TIP_HINT =
  'relative after:pointer-events-none after:absolute after:inset-x-0 after:-bottom-1 after:border-b-2 after:border-dotted after:border-ink-4';

export function hasBreakdown(item: StatItem): boolean {
  return (item.breakdown?.length ?? 0) > 1;
}

export function StatFigure({
  figure,
  size
}: {
  readonly figure: FigureArt;
  readonly size: 44 | 76;
}) {
  return <FigureImage figure={figure} size={size} />;
}

/**
 * 사업장별 숫자를 낭독기에 늘 읽히는 숨은 글로 둔다. Base UI 팁은 손잡이에 설명 관계(`aria-describedby`)를 걸지 않아, 팁만으로는 화면 읽기
 * 사용자가 사업장별 숫자를 듣지 못한다 — 팁은 눈으로 보는 사람을 위한 같은 글이다(#1177 접근성 리뷰).
 */
export function BreakdownText({ rows }: { readonly rows: readonly StatBreakdownRow[] }) {
  return (
    <span className='sr-only'>
      {`, 사업장별 ${rows.map((row) => `${row.name} ${row.value}`).join(', ')}`}
    </span>
  );
}

/** 팁 손잡이의 동작이다. 시안의 팁은 올리면 바로 뜨고(`.kpi:hover .fbk`), 손잡이를 눌러도 닫히지 않는다(누르는 것이 팁을 여는 사람도 있다). */
export const TIP_TRIGGER_PROPS = { delay: 0, closeOnClick: false } as const;

/** 사업장별 숫자 팁(시안 `.kpi .fbk`): 어두운 말풍선에 이름 왼쪽·숫자 오른쪽 줄을 쌓는다. 열두 곳을 넘으면 두 단으로 나눠 화면 밖으로 넘지 않게 한다. */
export function BreakdownTip({ rows }: { readonly rows: readonly StatBreakdownRow[] }) {
  const columns = rows.length > 12 ? 2 : 1;
  return (
    <TooltipContent
      side='bottom'
      align='start'
      sideOffset={6}
      className='grid max-w-none min-w-55 grid-flow-col gap-x-6 gap-y-1 rounded-panel px-3.5 py-2.5'
      style={{ gridTemplateRows: `repeat(${Math.ceil(rows.length / columns)}, auto)` }}
    >
      {rows.map((row) => (
        <span key={row.key} className='flex items-baseline justify-between gap-6'>
          <span className='font-medium text-background/75'>{row.name}</span>
          <span className='font-bold tabular-nums'>{row.value}</span>
        </span>
      ))}
    </TooltipContent>
  );
}

function ValueText({ item, size }: { readonly item: StatItem; readonly size: 'stat' | 'tile' }) {
  const { value } = item;
  const color = item.meaning === 'eatbid' ? 'text-eatbid' : 'text-ink-1';
  if (value.kind === 'loading')
    return (
      <span className='text-stat'>
        <Skeleton className='inline-block h-[1lh] w-28 rounded-row align-top' />
      </span>
    );
  if (value.kind === 'name')
    return (
      // 두 줄을 넘는 이름은 줄여 보이고, 마우스를 올리면 전체 이름이 뜬다(낭독기는 줄이지 않은 글을 읽는다). 그림이 없으면 오른쪽을 비우지 않는다.
      <span
        title={value.text}
        className={cn(
          'line-clamp-2 font-bold break-keep text-stat-name',
          size === 'tile' && item.figure !== undefined && 'pr-23',
          color
        )}
      >
        {value.text}
      </span>
    );
  return (
    <span className={cn('text-stat font-extrabold tracking-number tabular-nums', color)}>
      {value.kind === 'none' ? '–' : <FlowNumber value={value.value} kind={value.format} />}
    </span>
  );
}

/**
 * 숫자 줄이다. 팁이 있고 칸 자체가 링크가 아니면 숫자를 단추로 감싸 팁의 손잡이로 쓴다 — 마우스와 키보드 초점 둘 다로 열려야 하고(#1177 인수
 * 기준), 링크 안에는 단추를 둘 수 없어 링크인 칸은 칸 전체가 손잡이다.
 */
export function ValueLine({
  item,
  size
}: {
  readonly item: StatItem;
  readonly size: 'stat' | 'tile';
}) {
  const text = <ValueText item={item} size={size} />;
  if (!hasBreakdown(item) || item.href !== undefined || item.value.kind === 'loading') return text;
  return (
    <Tooltip>
      <TooltipTrigger
        {...TIP_TRIGGER_PROPS}
        className={cn(
          '-mx-1 w-fit cursor-pointer rounded-focus px-1 text-start hover:bg-press',
          TIP_HINT,
          FOCUS
        )}
      >
        {text}
        <BreakdownText rows={item.breakdown ?? []} />
      </TooltipTrigger>
      <BreakdownTip rows={item.breakdown ?? []} />
    </Tooltip>
  );
}

/**
 * 보조 글이다. 흰 카드 위는 글자 3이고, 색조 카드 위는 글자 2다 — 그라데이션 바탕 위 13px 글자 3은 그려진 픽셀로 4.3~4.5:1이라 4.5:1에 못 미친다
 * (#1177 시각 리뷰, screen-system §11). 시안의 `#6b7684`는 더 흐렸다.
 */
export function SubText({
  item,
  tinted = false,
  className
}: {
  readonly item: StatItem;
  readonly tinted?: boolean;
  readonly className?: string;
}) {
  if (item.value.kind === 'loading')
    return (
      <span className={cn('text-table', className)}>
        <Skeleton className='inline-block h-[1lh] w-36 align-top' />
      </span>
    );
  return (
    <span className={cn('text-table', tinted ? 'text-ink-2' : 'text-ink-3', className)}>
      {item.sub}
    </span>
  );
}
