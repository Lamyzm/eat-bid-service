/** @module 책임: 투찰률 그래프 범례 한 줄을 그림의 표지(축 밖 세모 포함)와 같은 꼴로 그린다. 항목 고르기와 점 수는 표시 모델이 정한다. */
import type { LegendItem, LegendMark } from '../utils/rate-legend';

const MARK_CLASS: Record<Exclude<LegendMark, 'edge-low' | 'edge-high'>, string> = {
  winning: 'size-2.5 rounded-full bg-brand',
  mine: 'size-2.5 rounded-full bg-ink-1',
  'mine-won': 'size-2.5 rounded-full bg-ink-1 ring-2 ring-brand',
  submitted: 'size-2.5 rounded-full bg-ink-3 opacity-45',
  below: 'size-2.5 rounded-full bg-danger',
  floor: 'h-0 w-5 border-t-2 border-dashed border-ink-2'
};

/** 축 밖 세모 표지다. 그림의 세모와 같은 꼴로 그린다. 색은 점마다 달라 범례는 중립 회색이다. */
function EdgeTriangle({ mark }: { readonly mark: 'edge-low' | 'edge-high' }) {
  return (
    <svg aria-hidden viewBox='0 0 12 10' className='size-3 shrink-0 fill-ink-2'>
      <polygon points={mark === 'edge-low' ? '0,0 12,0 6,10' : '0,10 12,10 6,0'} />
    </svg>
  );
}

export function RateChartLegend({ items }: { readonly items: readonly LegendItem[] }) {
  if (items.length === 0) return null;
  return (
    <ul
      aria-label='범례'
      className='flex flex-wrap items-center gap-x-6 gap-y-1 text-label text-ink-2'
    >
      {items.map((item) => (
        <li key={item.mark} className='inline-flex items-center gap-2 whitespace-nowrap'>
          {item.mark === 'edge-low' || item.mark === 'edge-high' ? (
            <EdgeTriangle mark={item.mark} />
          ) : (
            <span aria-hidden className={`inline-block shrink-0 ${MARK_CLASS[item.mark]}`} />
          )}
          {item.name}
          {item.count === null ? null : (
            <b
              className={`font-bold tabular-nums ${item.mark === 'below' ? 'text-danger' : 'text-ink-1'}`}
            >
              {item.count}
            </b>
          )}
          {item.deepest === null ? null : (
            <span>
              · {item.deepest.lead} <b className='font-bold text-danger'>{item.deepest.value}</b>
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
