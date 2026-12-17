/** @module 책임: 그림 하나의 hover 상태(포인터에서 가장 가까운 점 하나)를 쥐고 포인터 사건을 그 점으로 바꾼다. */
'use client';

import { type PointerEvent, useState } from 'react';

import { nearestPoint, type PlotPoint } from './nearest-point';

/** 포인터가 점에서 이만큼(px) 넘게 떨어지면 팁을 닫는다. 점 반지름 3과 손 떨림을 넉넉히 덮는 값이다. */
const HOVER_RADIUS = 24;

export function usePlotHover<T extends PlotPoint>(points: readonly T[]) {
  const [active, setActive] = useState<T | null>(null);
  return {
    active,
    onPointerMove: (event: PointerEvent<SVGSVGElement>) => {
      const box = event.currentTarget.getBoundingClientRect();
      setActive(
        nearestPoint(points, event.clientX - box.left, event.clientY - box.top, HOVER_RADIUS)
      );
    },
    onPointerLeave: () => setActive(null)
  };
}
