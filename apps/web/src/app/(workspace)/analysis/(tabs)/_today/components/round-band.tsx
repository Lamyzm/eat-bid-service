/**
 * @module 책임: 바닥 오늘 회차 띠 — 아침 정리 회차 상자, 시간 축 위 새 공고 막대(위)·개찰 결과 막대(아래)·받은 것 없는 회차 동그라미,
 * 지금 선과 시각 눈금 — 를 그린다. 그림은 낭독에서 빼고 회차 수 문장 하나를 읽힌다.
 */
import type { CSSProperties } from 'react';

import { cn } from '@/shared/lib/cn';

import type { BandMark, BandView } from '../utils/present-band';

const percent = (ratio: number) => `${(ratio * 100).toFixed(3)}%`;

function Marks({ marks, side }: { readonly marks: readonly BandMark[]; readonly side: 'up' | 'down' }) {
  return marks.map((mark) =>
    mark.height === 0 ? (
      <span
        key={mark.key}
        title={mark.label}
        className={cn(
          // 좁은 폭은 받은 것 없는 회차 동그라미를 빼 막대끼리 붙어 보이지 않게 한다.
          'absolute size-1.5 -translate-x-1/2 rounded-full border border-ink-3 bg-panel max-sm:hidden',
          side === 'up' ? 'bottom-1/2 mb-0.5' : 'top-1/2 mt-0.5'
        )}
        style={{ left: percent(mark.x) }}
      />
    ) : (
      <span
        key={mark.key}
        title={mark.label}
        className={cn(
          'absolute w-1 -translate-x-1/2 rounded-full',
          side === 'up' ? 'bottom-1/2 bg-ink-3' : 'top-1/2 bg-ink-1'
        )}
        style={{ left: percent(mark.x), height: `calc(${percent(mark.height)} * 0.46)` } as CSSProperties}
      />
    )
  );
}

export function RoundBand({ view }: { readonly view: BandView }) {
  return (
    <section
      aria-labelledby='today-band-title'
      className='today-band rounded-panel bg-panel px-5 py-4 shadow-panel'
    >
      <div className='flex flex-wrap items-center justify-between gap-x-4 gap-y-1 pb-3'>
        <h2 id='today-band-title' className='text-label font-bold text-ink-1'>
          오늘 수집 시각
        </h2>
        <ul aria-hidden='true' className='m-0 flex list-none flex-wrap items-center gap-3 p-0 text-table text-ink-2'>
          <li className='inline-flex items-center gap-1.5'>
            <span className='inline-block h-3 w-1 rounded-full bg-ink-3' />새 공고
          </li>
          <li className='inline-flex items-center gap-1.5'>
            <span className='inline-block h-3 w-1 rounded-full bg-ink-1' />
            개찰 결과
          </li>
          <li className='inline-flex items-center gap-1.5'>
            <span className='inline-block size-1.5 rounded-full border border-ink-3' />
            받은 것 없음
          </li>
        </ul>
      </div>
      <p className='sr-only'>{view.summary}</p>
      <div aria-hidden='true' className='flex items-stretch gap-4 max-sm:flex-col'>
        {view.reconcile.length === 0 ? null : (
          <div className='flex shrink-0 flex-col gap-1'>
            {view.reconcile.map((box) => (
              <div key={box.key} className='rounded-control bg-press px-4 py-2 text-center text-table'>
                <p className='text-ink-2 tabular-nums'>{box.time}</p>
                <p className='font-semibold text-ink-1 tabular-nums'>{box.text}</p>
              </div>
            ))}
          </div>
        )}
        <div className='min-w-0 flex-1'>
          <div className='relative h-20 rounded-control bg-press/60'>
            <span className='absolute inset-x-0 top-1/2 h-px bg-line' />
            <Marks marks={view.notices} side='up' />
            <Marks marks={view.results} side='down' />
            {view.now === null ? null : (
              <span className='absolute inset-y-0 w-px bg-ink-1' style={{ left: percent(view.now.x) }}>
                <span className='absolute -top-5 -translate-x-1/2 text-table font-semibold text-ink-1 tabular-nums'>
                  {view.now.label}
                </span>
              </span>
            )}
          </div>
          <div className='relative h-6 text-table text-ink-3'>
            {view.ticks.map((tick) => (
              <span
                key={tick.label}
                className='absolute top-1 -translate-x-1/2 tabular-nums'
                style={{ left: percent(tick.x) }}
              >
                {tick.label}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
