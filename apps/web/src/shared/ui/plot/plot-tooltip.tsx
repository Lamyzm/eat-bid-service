/**
 * @module 책임: 그림 위 가상 점(DOM 요소가 없는 자리)에 부품판 팁 하나를 붙이고, 팁이 짚은 점과 그림 안 범례를 가리지 않게 자리를 비킨다.
 * 어느 점인지는 `use-plot-hover`가, 팁 글은 부르는 그림이 정한다.
 */
'use client';

import type { ReactNode } from 'react';

import { Tooltip, TooltipContent } from '@/shared/ui/tooltip';

interface PlotTooltipProps {
  /** 그림 틀(`PlotFrame`의 `onFrame`이 준 요소)이다. 점 좌표는 이 틀 왼쪽 위에서 잰 값이다. */
  readonly frame: HTMLElement | null;
  readonly point: { readonly x: number; readonly y: number } | null;
  /** 그림 위-왼쪽 범례가 비운 높이(px)다. 팁은 틀 안 그 아래에서만 뜬다 — 위에 자리가 없으면 점 아래로 뒤집힌다(§9.6). */
  readonly legendInset?: number;
  readonly children: ReactNode;
}

/**
 * 점 가운데에서 팁 가장자리까지의 틈(px)이다. 짚은 점 고리(반지름 9)보다 커야 팁이 짚은 점을 덮지 않는다 — 8이면 고리 위쪽이 팁 밑에 깔렸다.
 */
const TIP_GAP_PX = 14;

export function PlotTooltip({ frame, point, legendInset = 0, children }: PlotTooltipProps) {
  return (
    <Tooltip open={point !== null}>
      <TooltipContent
        variant='kit'
        side='top'
        sideOffset={TIP_GAP_PX}
        // 팁이 닿을 수 있는 칸을 그림 틀에서 범례가 비운 위쪽을 뺀 자리로 둔다. 틀이 없으면(첫 칠 전) 기본 칸(화면)을 쓴다.
        collisionBoundary={frame ?? 'clipping-ancestors'}
        collisionPadding={{ top: legendInset, right: 0, bottom: 0, left: 0 }}
        // 점마다 trigger를 두지 않는다. 틀의 지금 자리에 점 좌표를 더한 크기 0 상자가 기준이다(Base UI VirtualElement).
        anchor={{
          getBoundingClientRect: () => {
            const box = frame?.getBoundingClientRect();
            const x = (box?.left ?? 0) + (point?.x ?? 0);
            const y = (box?.top ?? 0) + (point?.y ?? 0);
            return DOMRect.fromRect({ x, y, width: 0, height: 0 });
          }
        }}
        className='pointer-events-none'
      >
        {children}
      </TooltipContent>
    </Tooltip>
  );
}
