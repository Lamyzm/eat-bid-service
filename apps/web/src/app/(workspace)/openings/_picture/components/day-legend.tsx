/** @module 책임: 하루 그림의 색과 모양이 무엇인지 알리는 범례다. 지금 그림에 그린 것만 쓰고, 오른쪽부터 채워 하나가 늘어도 나머지가 움직이지 않는다. */
import type { DayView } from '@/app/(workspace)/openings/_utils/day-view';
import { cn } from '@/shared/lib/cn';

export function DayLegend({
  view: { who, items },
  spread
}: {
  readonly view: DayView;
  /** 다른 업체가 막대가 아니라 점이다. */
  readonly spread: boolean;
}) {
  if (items.length === 0) return null;
  const own = items.some(({ mine }) => mine !== null && mine.top !== null);
  const recommended = who === 'mine' && items.some(({ mine }) => mine?.top?.recommended != null);
  return (
    <ul className='flex justify-end gap-4 text-label font-semibold whitespace-nowrap text-tile-sub max-sm:gap-2.5 max-sm:text-table'>
      {recommended ? <LegendEntry mark='size-2 rotate-45 bg-plot-k2' text='eatbid 추천' /> : null}
      {own ? <LegendEntry mark='size-2.5 rounded-full bg-plot-mine' text='내 값' /> : null}
      <LegendEntry
        mark={cn(
          'bg-(--eb-day-above)',
          spread ? 'size-1.75 rounded-full' : 'h-1 w-2.5 rounded-full'
        )}
        text='다른 업체'
      />
    </ul>
  );
}

function LegendEntry({ mark, text }: { readonly mark: string; readonly text: string }) {
  return (
    <li className='flex items-center gap-1.5'>
      <span aria-hidden className={cn('shrink-0', mark)} />
      {text}
    </li>
  );
}
