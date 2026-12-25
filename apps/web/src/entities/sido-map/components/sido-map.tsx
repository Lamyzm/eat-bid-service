/**
 * @module 책임: 시도를 누르거나 키보드로 고르는 지도를 그린다(탭 정지 하나 + 화살표). 칠 색은 부르는 화면이 시도마다 정한다. 확대·이동은 없다.
 */
'use client';

import { type KeyboardEvent, type ReactNode, useRef, useState } from 'react';

import { cn } from '@/shared/lib/cn';

import { drawableShapeKeys, unusedShapeKeys } from '../utils/sido-shape-keys';
import { SidoCanvas, SidoShape } from './sido-shape';

export interface SidoMapItem {
  /** 시도 코드의 code value id다. 고름 상태의 키다. */
  readonly id: string;
  readonly shapeKeys: readonly string[];
  /** 칠 class다(`fill-map-3`). */
  readonly className: string;
  /** 칠의 짙기(0~1)다. 단계 색 대신 색 하나를 이어지는 짙기로 쓰는 지도가 준다. */
  readonly fillOpacity?: number;
  /** 낭독 이름 `경남, 낙찰 공고 1,204건`이다. */
  readonly label: string;
}

// 키보드: 지도 전체가 탭 정지 하나이고(roving tabindex) 화살표로 시도를 옮긴다(L3 결정). 같은 고름을 하는 목록이나 고르기가 화면에 함께
// 있으므로 지도는 마우스·키보드 지름길이다(05 §5.4).
export function SidoMap({
  items,
  selected,
  onSelect,
  label,
  restClassName,
  onKeyboardFocus,
  children
}: {
  readonly items: readonly SidoMapItem[];
  readonly selected: string | null;
  readonly onSelect: (id: string) => void;
  /** 지도 묶음 이름이다. */
  readonly label: string;
  /** 어느 시도도 쓰지 않은 도형의 칠이다. 주지 않으면 그 자리를 비운다. */
  readonly restClassName?: string;
  /** 키보드로 옮겨 간 시도다. 초점이 떠나면 null이다. 도형을 가리는 이름표를 얹는 화면이 이름표에도 초점을 그릴 때 쓴다. */
  readonly onKeyboardFocus?: (id: string | null) => void;
  /** 도형 위에 덧그릴 것이다(`sido-map-outline`). 초점 고리보다 아래에 선다. */
  readonly children?: ReactNode;
}) {
  const drawn = items.filter((item) => drawableShapeKeys(item.shapeKeys).length > 0);
  const rest =
    restClassName === undefined ? [] : unusedShapeKeys(drawn.flatMap((item) => item.shapeKeys));
  const [focused, setFocused] = useState<string | null>(null);
  const refs = useRef(new Map<string, SVGGElement>());
  // 초점이 있던 시도나 고른 시도가 새 자료에서 빠져도 Tab으로 지도에 들어갈 자리가 있어야 한다.
  const stop =
    [focused, selected].find((held) => drawn.some(({ id }) => id === held)) ?? drawn[0]?.id ?? null;
  const ring = drawableShapeKeys(drawn.find(({ id }) => id === stop)?.shapeKeys ?? []);

  const move = (event: KeyboardEvent<SVGGElement>, index: number) => {
    const last = drawn.length - 1;
    const next =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? Math.min(last, index + 1)
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? Math.max(0, index - 1)
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : null;
    if (next !== null) {
      event.preventDefault();
      const id = drawn[next]?.id;
      if (id === undefined) return;
      setFocused(id);
      refs.current.get(id)?.focus();
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      const id = drawn[index]?.id;
      if (id !== undefined) onSelect(id);
    }
  };

  return (
    <SidoCanvas role='group' aria-label={label}>
      {rest.map((key) => (
        <SidoShape key={key} shapeKey={key} className={restClassName} />
      ))}
      {drawn.map((item, index) => (
        <g
          key={item.id}
          ref={(node) => {
            if (node === null) refs.current.delete(item.id);
            else refs.current.set(item.id, node);
          }}
          role='button'
          aria-label={item.label}
          aria-pressed={item.id === selected}
          tabIndex={item.id === stop ? 0 : -1}
          onClick={() => onSelect(item.id)}
          onKeyDown={(event) => move(event, index)}
          onFocus={({ currentTarget }) => {
            setFocused(item.id);
            onKeyboardFocus?.(currentTarget.matches(':focus-visible') ? item.id : null);
          }}
          onBlur={() => onKeyboardFocus?.(null)}
          className='cursor-pointer outline-none'
        >
          {drawableShapeKeys(item.shapeKeys).map((key) => (
            <SidoShape
              key={key}
              shapeKey={key}
              className={cn(
                item.className,
                'transition-[opacity,fill,fill-opacity] duration-(--motion-duration-enter) hover:opacity-80'
              )}
              fillOpacity={item.fillOpacity}
            />
          ))}
        </g>
      ))}
      {children}
      {/* 초점 고리는 맨 위에 다시 그린다. 제자리에 그리면 나중에 그린 이웃 시도가 덮는다. 키보드 초점이 있을 때만 보인다(`sido-map.css`). */}
      <g aria-hidden className='sido-map-focus'>
        {ring.map((key) => (
          <SidoShape key={key} shapeKey={key} className='sido-map-focus-halo' />
        ))}
        {ring.map((key) => (
          <SidoShape key={key} shapeKey={key} />
        ))}
      </g>
      {/* 본토 가까이 옮겨 그린 울릉도를 둘러 "따로 넣은 섬"임을 말한다. */}
      <rect x='415' y='121' width='25' height='24' rx='3' className='sido-map-inset' />
    </SidoCanvas>
  );
}
