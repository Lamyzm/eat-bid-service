/**
 * @module 책임: 시도 17칸 지도를 inline SVG로 그리고 칠 단계·고른 시도 윤곽·키보드 고름(탭 정지 하나 + 화살표)을 맡는다. 동해 섬(울릉도)은
 * 본토 가까이 작은 상자로 옮겨 그린다. 확대·이동은 없다.
 */
'use client';

import { type KeyboardEvent, useId, useRef, useState } from 'react';

import { cn } from '@/shared/lib/cn';

import type { MapStep } from '../_utils/map-steps';
import { SIDO_PATHS } from '../_utils/sido-paths';
import './sido-map.css';

export interface SidoShapeView {
  /** 시도 전체 코드의 code value id다. 고름 상태의 키다. */
  readonly id: string;
  readonly shapeKeys: readonly string[];
  readonly step: MapStep;
  /** 낭독 이름 `경남, 낙찰 공고 1,204건`이다. */
  readonly label: string;
}

/**
 * 도형 묶음의 경북 칸에는 본토에서 동쪽으로 멀리 떨어진 섬 조각(x 511~524)이 함께 있다. 그대로 그리면 viewBox가 본토(동쪽 끝 x≈397)보다
 * 120 넓어져 지도가 작아지고, 섬은 지도 밖에 잘못 찍힌 점처럼 보인다(#929 리뷰). 그래서 본토 쪽만 잘라 그리고, 섬은 같은 path를
 * 본토 가까이 옮겨 작은 상자 안에 다시 그린다 — 지도 책의 "따로 넣은 섬" 꼴이다. 도형 자산(생성물)은 고치지 않는다.
 */
const ISLAND_KEY = 'north-gyeongsang';
const ISLAND_FROM_X = 500;
const ISLAND_SHIFT_X = -90;
const VIEW_BOX = '0 0 452 631';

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
  const clipId = useId();
  const mainland = `${clipId}-mainland`;
  const island = `${clipId}-island`;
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
    <svg viewBox={VIEW_BOX} role='group' aria-label={label} className='sido-map'>
      <defs>
        <clipPath id={mainland}>
          <rect x='0' y='0' width={ISLAND_FROM_X} height='631' />
        </clipPath>
        <clipPath id={island}>
          <rect x={ISLAND_FROM_X} y='0' width='100' height='631' />
        </clipPath>
      </defs>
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
            {shape.shapeKeys.map((key) => {
              const d = SIDO_PATHS[key];
              if (d === undefined) return null;
              const fill = cn(FILL[shape.step], 'transition-opacity hover:opacity-80');
              if (key !== ISLAND_KEY) return <path key={key} d={d} className={fill} />;
              return (
                <g key={key}>
                  <path d={d} className={fill} clipPath={`url(#${mainland})`} />
                  <g transform={`translate(${ISLAND_SHIFT_X} 0)`}>
                    <rect x='505' y='121' width='25' height='24' rx='3' className='sido-map-inset' />
                    <path d={d} className={fill} clipPath={`url(#${island})`} />
                  </g>
                </g>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}
