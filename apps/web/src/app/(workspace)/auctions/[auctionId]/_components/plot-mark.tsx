/** @module 책임: 그림의 값 점 하나를 대상의 색과 모양으로 그린다. 하한미달은 같은 모양의 빈 테두리다. */
import { cn } from '@/shared/lib/cn';

import type { PlotLook } from '../_utils/plot-look';

export function PlotMark({
  look,
  x,
  y,
  radius,
  low = false
}: {
  readonly look: PlotLook;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  /** 하한 아래의 값이다. */
  readonly low?: boolean;
}) {
  const paint = low ? cn('fill-panel', look.stroke) : cn(look.fill, 'stroke-panel');
  const strokeWidth = low ? 2.5 : 2;
  switch (look.shape) {
    case 'circle':
      return <circle cx={x} cy={y} r={radius} className={paint} strokeWidth={strokeWidth} />;
    case 'square':
      return (
        <rect
          x={x - radius + 0.5}
          y={y - radius + 0.5}
          width={2 * radius - 1}
          height={2 * radius - 1}
          rx={2}
          className={paint}
          strokeWidth={strokeWidth}
        />
      );
    case 'triangle':
      return (
        <path
          d={`M${x} ${y - radius - 1}l${radius + 1} ${2 * radius}h${-2 * radius - 2}z`}
          strokeLinejoin='round'
          className={paint}
          strokeWidth={strokeWidth}
        />
      );
    case 'diamond': {
      const reach = radius + 1.5;
      return (
        <path
          d={`M${x} ${y - reach}l${reach} ${reach}l${-reach} ${reach}l${-reach} ${-reach}z`}
          strokeLinejoin='round'
          className={paint}
          strokeWidth={strokeWidth}
        />
      );
    }
  }
}
