/**
 * @module 책임: 칸의 기본 모습을 이루는 조각 — 큰 숫자와 단위, 설명 한 줄, 그림 자리, 범례, 이름 단 숫자, 오른쪽 위 표지, 그림이나 흰 자료 판을 옆에
 * 세우는 배치, 들어가는 만큼만 보이는 목록, 따로 누르거나 적는 자리 — 를 그린다. 크기는 창이 아니라 칸을 따르고(container query), 옆으로 밀려난 칸에서는 숫자만 남는다(`expand-board.css`).
 */
import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { Icons } from '@/shared/ui/icons';
import { Toggle } from '@/shared/ui/toggle';

import type { TileTone } from './board-tile';
import { EntryNumber } from './entry-number';

export interface TileNumberProps {
  /**
   * `hero`는 한두 글자로 칸을 채우는 숫자(내 순위 `2등`), `lead`는 칸의 주인공 숫자, `fact`는 그림이 주인공인 칸의 숫자, `name`은 숫자 대신 서는
   * 이름(업체·기관)이다. 이름은 길이를 알 수 없어 한 줄을 넘으면 말줄임한다.
   */
  readonly size?: 'hero' | 'lead' | 'fact' | 'name';
  /** 숫자 뒤 작은 단위다(`건`, `등`). `%`는 값의 일부라 숫자와 같은 크기로 `children`에 함께 쓴다. */
  readonly unit?: string;
  /** 그림이 숫자를 이미 품은 칸(시계 다이얼)에서 쓴다. 옆으로 밀려나 그림이 사라질 때만 보인다. */
  readonly asideOnly?: boolean;
  /** 줄을 맞춰 견주지 않고 혼자 서는 수에 쓴다. 숫자 폭을 고정하지 않아 `1`로 시작하는 수도 제목과 왼쪽이 맞는다. */
  readonly still?: boolean;
  /** 글자로 주면 숫자가 굴러 바뀐다. 요소로 주면 움직임은 부르는 쪽이 정한다. */
  readonly children: ReactNode;
}

export function TileNumber({
  size = 'lead',
  unit,
  asideOnly = false,
  still = false,
  children
}: TileNumberProps) {
  return (
    <p
      data-slot='tile-number'
      data-size={size}
      data-aside-only={asideOnly || undefined}
      className={still ? undefined : 'tabular-nums'}
    >
      {/* 글자로 받은 숫자는 화면에 처음 들어올 때와 바뀔 때 굴러간다. 이름은 굴리지 않는다. */}
      {typeof children === 'string' && size !== 'name' ? (
        <EntryNumber followed={unit !== undefined}>{children}</EntryNumber>
      ) : (
        children
      )}
      {unit === undefined ? null : <small>{unit}</small>}
    </p>
  );
}

/** 칸 오른쪽 위, `+` 왼쪽에 서는 짧은 표지의 자리다. 나타나고 사라져도 아래가 움직이지 않고, 옆으로 밀려난 칸에서는 보이지 않는다. */
export function TileCorner({ children }: { readonly children: ReactNode }) {
  return <div data-slot='tile-corner'>{children}</div>;
}

export function TileCaption({ children }: { readonly children: ReactNode }) {
  return <p data-slot='tile-caption'>{children}</p>;
}

/**
 * 그림 자리다. 숫자와 설명을 뺀 남은 높이를 모두 쓰고 그림은 바닥에 붙는다. 안의 그림은 `cqw`·`cqh`나 SVG `viewBox`로 이 자리에 맞춘다 — JS로 재서
 * 자르지 않는다. 읽기 도구에는 숫자와 설명이 이미 말한 것이라 숨기지 않고, 그림이 뜻을 더하면 부르는 쪽이 이름을 단다.
 */
export function TileFigure({ children }: { readonly children: ReactNode }) {
  return <div data-slot='tile-figure'>{children}</div>;
}

/** 그림의 범례다. `head`는 제목 줄의 제목 옆(그림이 칸 폭을 다 쓰는 선 그림), 없으면 놓인 자리에 선다. 좁은 칸의 `head`는 설명 아래로 내려온다. */
export function TileLegend({
  place = 'inline',
  children
}: {
  readonly place?: 'inline' | 'head';
  readonly children: ReactNode;
}) {
  return (
    <p data-slot='tile-legend' data-place={place}>
      {children}
    </p>
  );
}

/** 범례 한 이름이다. 표지의 색은 `className`으로 준다(`bg-tile-mark`). 그림이 점이면 `rounded-full`을 더한다. */
export function LegendMark({
  className,
  tone,
  children
}: {
  readonly className: string;
  /** 표지가 칸과 다른 뜻 색일 때 준다. */
  readonly tone?: TileTone;
  readonly children: ReactNode;
}) {
  return (
    <span data-slot='legend-mark'>
      <span aria-hidden data-tile-tone={tone} className={className} />
      {children}
    </span>
  );
}

/** 누르면 그림에서 그 줄이 꺼지고 켜지는 범례다. 칸 전체를 덮은 누름 자리보다 앞에 서서, 눌러도 칸이 펼쳐지지 않는다. */
export function LegendToggle({
  className,
  pressed,
  onPressedChange,
  children
}: {
  /** 표지의 색과 모양이다. */
  readonly className: string;
  readonly pressed: boolean;
  readonly onPressedChange: (pressed: boolean) => void;
  readonly children: ReactNode;
}) {
  return (
    <Toggle
      variant='outline'
      data-slot='legend-toggle'
      pressed={pressed}
      onPressedChange={onPressedChange}
      // 칸 전체를 덮은 누름 자리(z-1)보다 앞에 선다. 손가락으로 누르는 화면에서는 보이는 꼴은 두고 누름 영역만 44px 높이로 넓힌다.
      className='relative z-2 max-w-48 pointer-coarse:after:absolute pointer-coarse:after:-inset-y-2 pointer-coarse:after:inset-x-0 rounded-cta border-line text-table font-semibold text-ink-3 aria-pressed:bg-panel aria-pressed:text-ink-1'
    >
      <span aria-hidden className={cn('size-2.5 shrink-0', className, !pressed && 'opacity-35')} />
      <span className='truncate'>{children}</span>
    </Toggle>
  );
}

/** 켜고 끄는 범례가 서는 자리다. 켤 줄이 없어도 높이를 남겨, 줄이 생기거나 없어져도 아래 그림이 움직이지 않는다. 좁은 칸에서는 늘 둘째 줄에 선다. */
export function LegendToggles({ children }: { readonly children: ReactNode }) {
  return (
    <span
      data-slot='legend-toggles'
      className='flex min-h-8 basis-full flex-wrap gap-x-4 gap-y-1.5 @2xl/tile:basis-auto'
    >
      {children}
    </span>
  );
}

export interface TileFact {
  readonly key: string;
  /** 숫자의 이름이다. 그림과 색으로 이어지면 `LegendMark`로 준다. */
  readonly name: ReactNode;
  readonly value: ReactNode;
  /** 짚는 동안 숫자가 바뀌는 자리에 준다. 가장 긴 글의 폭만큼 자리를 두어 옆 숫자가 움직이지 않는다. */
  readonly widest?: string;
}

/** 이름을 단 숫자를 나란히 세운다. 옆으로 밀려난 칸에서도 이름과 함께 남는다. */
export function TileFacts({ facts }: { readonly facts: readonly TileFact[] }) {
  return (
    <dl data-slot='tile-facts' className='tabular-nums'>
      {facts.map(({ key, name, value, widest }) => (
        <div key={key}>
          <dt>{name}</dt>
          <dd data-widest={widest}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** 폭이 넓고 낮은 칸이다. 숫자와 설명은 왼쪽, 그림은 오른쪽에 나란히 선다. 옆으로 밀려나면 숫자만 남는다. */
export function TileBeside({
  figure,
  children
}: {
  /** 오른쪽의 `TileFigure`다. */
  readonly figure: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <div data-slot='tile-beside'>
      <div>{children}</div>
      {figure}
    </div>
  );
}

/**
 * 접힌 모습부터 오른쪽에 흰 자료 판이 서는 칸이다. 판의 단추와 링크만 따로 눌리고, 나머지 자리를 누르면 칸이 펼쳐진다. 칸 전체를 덮은 누름 단추의 `+`가 판에
 * 가리므로 판 위에 같은 표지를 그린다. 옆으로 밀려나면 판은 사라지고 왼쪽 숫자만 남는다. 휴대폰에서는 판이 숫자와 그림 아래로 내려간다.
 */
export function TileSplit({
  sheet,
  children
}: {
  readonly sheet: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <div data-slot='tile-split'>
      <div data-slot='tile-split-side'>{children}</div>
      <div data-slot='tile-split-sheet'>
        {sheet}
        <span aria-hidden data-slot='tile-mark'>
          <Icons.add className='size-4.5' strokeWidth={2.4} />
        </span>
      </div>
    </div>
  );
}

/** 그림 자리에 서는 목록이다. `li`를 넉넉히 넘기면 자리에 다 들어가는 줄까지만 보인다. */
export function TileList({ children }: { readonly children: ReactNode }) {
  return <ul data-slot='tile-list'>{children}</ul>;
}

/**
 * 칸 안에서 따로 누르거나 적는 것의 자리다(`넣을 공고 보기`, 사업자번호 입력). 칸 전체를 덮은 누름 자리보다 앞에 서므로 여기서 누르거나 Enter를 쳐도 칸은
 * 펼쳐지지 않는다. 칸 폴더가 z-index를 쓰는 대신 이 조각에 넣는다. `buttons`는 칸 아래 끝에 나란히 서는 단추, `form`은 폭을 다 쓰는 입력이다(큰 창은 칸
 * 가운데, 휴대폰은 제목 바로 아래). 칸이 옆으로 비키면 사라진다.
 *
 * 단추의 바탕은 부르는 쪽이 준다. `Button`의 파랑은 파란 칸에 묻히므로 흰 단추(`bg-panel text-ink-1 hover:bg-press`)나 칸 글자색 단추
 * (`bg-tile-ink text-tile-ground hover:bg-tile-ink/90`)를 쓴다.
 */
export function TileActions({
  layout = 'buttons',
  children
}: {
  readonly layout?: 'buttons' | 'form';
  readonly children: ReactNode;
}) {
  return (
    <div data-slot='tile-actions' data-layout={layout}>
      {children}
    </div>
  );
}
