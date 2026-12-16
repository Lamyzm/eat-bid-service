/**
 * @module 책임: 시도 17칸 지도를 inline SVG로 그리고 칠 단계·고른 시도 윤곽·키보드 고름(탭 정지 하나 + 화살표)을 맡는다. 확대·이동은 없다.
 */
'use client';

import { type KeyboardEvent, useRef, useState } from 'react';

import { cn } from '@/shared/lib/cn';

import type { MapStep } from '../_utils/map-steps';
import { SIDO_PATHS, SIDO_VIEW_BOX } from '../_utils/sido-paths';
import './sido-map.css';

export interface SidoShapeView {
  /** 시도 전체 코드의 code value id다. 고름 상태의 키다. */
  readonly id: string;
  readonly shapeKeys: readonly string[];
  readonly step: MapStep;
  /** 낭독 이름 `경남, 낙찰 공고 1,204건`이다. */
  readonly label: string;
}

const FILL: Record<MapStep, string> = {
  none: 'fill-press',
  'map-2': 'fill-map-2',
  'map-3': 'fill-map-3',
  'map-4': 'fill-map-4',
  'map-5': 'fill-map-5'
};

// 키보드: 지도 전체가 탭 정지 하나이고(roving tabindex) 화살표로 시도를 옮긴다(L3 결정). 시도 목록 표가 같은 고름을 한 번 더
// 가지므로 지도는 마우스·키보드 지름길이고, 표가 `표로 보기` 역할을 한다(05 §5.4).
export function SidoMap({
  shapes,
  selected,
  onSelect,
  label
}: {
  readonly shapes: readonly SidoShapeView[];
  readonly selected: string | null;
  readonly onSelect: (id: string) => void;
  /** 지도 묶음 이름이다. */
  readonly label: string;
}) {
  const drawn = shapes.filter((shape) =>
    shape.shapeKeys.some((key) => SIDO_PATHS[key] !== undefined)
  );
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
    <svg
      viewBox={SIDO_VIEW_BOX}
      role='group'
      aria-label={label}
      className='sido-map'
    >
      {drawn.map((shape, index) => {
        const on = shape.id === selected;
        return (
          <g
            key={shape.id}
            ref={(node) => {
              if (node === null) refs.current.delete(shape.id);
              else refs.current.set(shape.id, node);
            }}
            role='button'
            aria-label={shape.label}
            aria-pressed={on}
            tabIndex={shape.id === stop ? 0 : -1}
            onClick={() => onSelect(shape.id)}
            onKeyDown={(event) => move(event, index)}
            onFocus={() => setFocused(shape.id)}
            className='cursor-pointer outline-none'
          >
            {shape.shapeKeys.map((key) =>
              SIDO_PATHS[key] === undefined ? null : (
                <path
                  key={key}
                  d={SIDO_PATHS[key]}
                  className={cn(FILL[shape.step], 'transition-opacity hover:opacity-80')}
                />
              )
            )}
          </g>
        );
      })}
    </svg>
  );
}
