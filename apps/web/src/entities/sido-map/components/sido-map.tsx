/**
 * @module 책임: 시도를 누르거나 키보드로 고르는 지도를 그린다(탭 정지 하나 + 화살표). 칠 색은 부르는 화면이 시도마다 정한다. 확대·이동은 없다.
 */
'use client';

import { type KeyboardEvent, useRef, useState } from 'react';

import { cn } from '@/shared/lib/cn';

import { drawableShapeKeys, unusedShapeKeys } from '../utils/sido-shape-keys';
import { SidoCanvas, SidoShape } from './sido-shape';
import './sido-map.css';

export interface SidoMapItem {
  /** 시도 코드의 code value id다. 고름 상태의 키다. */
  readonly id: string;
  readonly shapeKeys: readonly string[];
  /** 칠 class다(`fill-map-3`). */
  readonly className: string;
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
  className,
  restClassName
}: {
  readonly items: readonly SidoMapItem[];
  readonly selected: string | null;
  readonly onSelect: (id: string) => void;
  /** 지도 묶음 이름이다. */
  readonly label: string;
  readonly className?: string;
  /** 어느 시도도 쓰지 않은 도형의 칠이다. 주지 않으면 그 자리를 비운다. */
  readonly restClassName?: string;
}) {
  const drawn = items.filter((item) => drawableShapeKeys(item.shapeKeys).length > 0);
  const rest =
    restClassName === undefined ? [] : unusedShapeKeys(drawn.flatMap((item) => item.shapeKeys));
  const [focused, setFocused] = useState<string | null>(null);
  const refs = useRef(new Map<string, SVGGElement>());
  const stop = focused ?? selected ?? drawn[0]?.id ?? null;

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
    <SidoCanvas role='group' aria-label={label} className={cn('sido-map', className)}>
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
          onFocus={() => setFocused(item.id)}
          className='cursor-pointer outline-none'
        >
          {drawableShapeKeys(item.shapeKeys).map((key) => (
            <SidoShape
              key={key}
              shapeKey={key}
              className={cn(item.className, 'transition-opacity hover:opacity-80')}
            />
          ))}
        </g>
      ))}
      {/* 본토 가까이 옮겨 그린 울릉도를 둘러 "따로 넣은 섬"임을 말한다. */}
      <rect x='415' y='121' width='25' height='24' rx='3' className='sido-map-inset' />
    </SidoCanvas>
  );
}
