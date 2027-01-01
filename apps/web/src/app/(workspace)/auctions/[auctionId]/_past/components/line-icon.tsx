/** @module 책임: 지난 낙찰의 줄 이름 옆 작은 표지를 그린다. 그림에서 그 줄이 서는 모양과 같고, 끈 줄은 옅은 회색이다. */
import { cn } from '@/shared/lib/cn';

import { PlotMark } from '@/app/(workspace)/auctions/[auctionId]/_components/plot-mark';
import type { PastLine } from '../utils/past-lines';

export type IconLine = Pick<PastLine, 'kind' | 'look' | 'on'>;

export function LineIcon({ line }: { readonly line: IconLine }) {
  return (
    <svg
      viewBox='0 0 18 18'
      aria-hidden
      className={cn('size-4.5 shrink-0', !line.on && 'opacity-35 grayscale')}
    >
      <Shape line={line} />
    </svg>
  );
}

function Shape({ line: { kind, look } }: { readonly line: IconLine }) {
  switch (kind) {
    case 'floor':
      return <path d='M2 9h14' className={look.stroke} strokeWidth={3.5} strokeLinecap='round' />;
    case 'crowd':
    case 'group':
      return (
        <g className={look.fill}>
          <circle cx={5} cy={6} r={2.4} />
          <circle cx={12} cy={5} r={2.4} />
          <circle cx={8} cy={12} r={2.4} />
          <circle cx={14} cy={12} r={2.4} />
        </g>
      );
    case 'region':
      return <rect x={2} y={3} width={14} height={12} rx={3} className={look.fill} />;
    case 'value':
      return <PlotMark look={look} x={9} y={9} radius={6.5} />;
  }
}
