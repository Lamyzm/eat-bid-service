/** @module 책임: 보는 동안 소식이 늘어난 시도를 지도 위에서 한 번 짙게 칠했다가 거둔다. 여러 시도가 함께 늘면 한꺼번에 한 번이다. 누름은 아래 지도가 받는다. */
'use client';

import { useLayoutEffect, useRef } from 'react';

import { SidoCanvas, SidoShape } from '@/entities/sido-map/components/sido-shape';
import { drawableShapeKeys } from '@/entities/sido-map/utils/sido-shape-keys';
import { arrivedFlashTime } from '@/shared/lib/time-policy';

import type { NewsKind } from '../utils/news';
import type { SidoView } from '../utils/present-regions';
import { grownSidos } from '../utils/grown-sidos';

/** 빨리 짙어지고 천천히 돌아온다. 다 짙어져도 이름표의 글자가 읽히고 아래 칠의 짙기가 비친다. */
const FLASH = { opacity: [0, 0.4, 0], offset: [0, 0.3, 1], easing: ['ease-out', 'ease-in-out'] };

export function SidoFlash({
  sidos,
  counted
}: {
  readonly sidos: readonly SidoView[];
  /** 무엇을 센 건수인가다. 볼 소식을 바꿔 달라진 건수는 새로 들어온 것이 아니다. */
  readonly counted: NewsKind;
}) {
  const canvas = useRef<SVGSVGElement>(null);
  const shown = useRef({ sidos, counted });
  useLayoutEffect(() => {
    const before = shown.current;
    shown.current = { sidos, counted };
    if (before.counted !== counted) return;
    const grown = grownSidos(before.sidos, sidos);
    for (const [index, { id }] of sidos.entries())
      if (grown.has(id)) canvas.current?.children[index]?.animate(FLASH, arrivedFlashTime);
  }, [sidos, counted]);
  return (
    <SidoCanvas ref={canvas} aria-hidden data-slot='sido-flash' className='pointer-events-none'>
      {sidos.map(({ id, shapeKeys }) => (
        <g key={id} className='fill-tile-ink opacity-0'>
          {drawableShapeKeys(shapeKeys).map((key) => (
            <SidoShape key={key} shapeKey={key} />
          ))}
        </g>
      ))}
    </SidoCanvas>
  );
}
