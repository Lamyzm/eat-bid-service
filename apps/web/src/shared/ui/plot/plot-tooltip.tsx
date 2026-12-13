/**
 * @module 책임: 그림 위 가상 점(DOM 요소가 없는 자리)에 부품판 팁 하나를 붙인다. 어느 점인지는 `use-plot-hover`가, 팁 글은 부르는 그림이 정한다.
 */
'use client';

import type { ReactNode } from 'react';

import { Tooltip, TooltipContent } from '@/shared/ui/tooltip';

interface PlotTooltipProps {
  /** 그림 틀(`PlotFrame`의 `onFrame`이 준 요소)이다. 점 좌표는 이 틀 왼쪽 위에서 잰 값이다. */
  readonly frame: HTMLElement | null;
  readonly point: { readonly x: number; readonly y: number } | null;
  readonly children: ReactNode;
}

export function PlotTooltip({ frame, point, children }: PlotTooltipProps) {
  return (
    <Tooltip open={point !== null}>
      <TooltipContent
        variant='kit'
        side='top'
        sideOffset={8}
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
