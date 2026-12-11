/**
 * @module 책임: 0.1%p 구간마다 공고 수를 막대와 표로 그린다. 낙찰 값 분포는 펼쳐 두고 하한선 분포는 접어 둔다 — 같은 부품을 두 쓰임이 쓴다.
 * 막대 줄은 판 폭 안에서만 나뉜다(`min-w-0`) — 구간이 백 개를 넘어도 칸 글자의 최소 폭이 판을 밀어 화면이 옆으로 늘지 않게 한다(#822).
 */
import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';

import type { Spread } from '../utils/present-spread';

/** 막대 칸 높이(px)다. */
const PLOT_HEIGHT = 96;

function Bars({ spread, label }: { readonly spread: Spread; readonly label: string }) {
  // 칸 사이 틈은 줄지 않는다. 구간이 많으면 틈만으로 판을 넘지 않게 1px로 줄인다.
  const gap = spread.dense ? 'gap-px' : 'gap-1';
  return (
    <>
      <ol
        aria-hidden
        className={cn('flex min-w-0 items-end border-b border-ink-3', gap)}
        style={{ height: `${PLOT_HEIGHT + 24}px` }}
      >
        {spread.bins.map((bin) => (
          <li
            key={bin.key}
            title={spread.dense ? `${bin.range}% ${formatCount(bin.count)}` : undefined}
            className='grid min-w-0 flex-1 justify-items-center gap-1'
          >
            {spread.dense ? null : (
              <span className='text-label font-bold tabular-nums'>{bin.count}</span>
            )}
            <span
              className='block w-full max-w-10 rounded-t-sm bg-brand'
              style={{
                height: `${Math.max(Math.round((bin.count / spread.peak) * PLOT_HEIGHT), 2)}px`
              }}
            />
          </li>
        ))}
      </ol>
      <ol aria-hidden className={cn('flex min-w-0', gap)}>
        {spread.bins.map((bin) => (
          <li
            key={bin.key}
            className='min-w-0 flex-1 text-center text-label whitespace-nowrap text-ink-2 tabular-nums'
          >
            {bin.tick}
          </li>
        ))}
      </ol>
      <table className='sr-only'>
        <caption>{label}</caption>
        <thead>
          <tr>
            <th scope='col'>기초금액 대비 %</th>
            <th scope='col'>공고</th>
          </tr>
        </thead>
        <tbody>
          {spread.bins.map((bin) => (
            <tr key={bin.key}>
              <th scope='row'>{bin.range}</th>
              <td>{formatCount(bin.count)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

export function SpreadPanel({
  id,
  title,
  detail,
  spread,
  folded
}: {
  readonly id: string;
  readonly title: string;
  readonly detail: string;
  readonly spread: Spread;
  readonly folded: boolean;
}) {
  const body =
    spread.total === 0 ? (
      <p className='text-body text-ink-2'>공고가 없어요.</p>
    ) : (
      <Bars spread={spread} label={title} />
    );
  if (folded)
    return (
      <details data-slot={id} className='rounded-panel bg-card px-7 py-4'>
        <summary className='w-fit cursor-pointer text-body font-bold'>
          {title} <span className='ml-2 font-normal text-ink-2'>{detail}</span>
        </summary>
        <div className='mt-4 grid gap-2'>{body}</div>
      </details>
    );
  return (
    <section
      aria-labelledby={`${id}-title`}
      data-slot={id}
      className='grid gap-3 rounded-panel bg-card px-7 py-6'
    >
      <div className='flex flex-wrap items-baseline justify-between gap-2'>
        <h2 id={`${id}-title`} className='text-title font-bold'>
          {title}
        </h2>
        <span className='text-label text-ink-2'>{detail}</span>
      </div>
      {body}
    </section>
  );
}
