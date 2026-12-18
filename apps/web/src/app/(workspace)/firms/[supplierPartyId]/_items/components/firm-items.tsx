/**
 * @module 책임: 품목 판 — 품목마다 넣은 공고 수 회색 막대(가장 많은 품목 대비, 달 막대와 같은 회색)와 더 옅은 `모름` 줄, 분모를 말하는 머리 글(`2026-09부터 공고 N건`) — 을 그린다.
 */
import { cn } from '@/shared/lib/cn';

import type { FirmItemsView } from '@/app/(workspace)/firms/[supplierPartyId]/_utils/firm-view';

export function FirmItems({ view }: { readonly view: FirmItemsView }) {
  return (
    <section
      aria-labelledby='firm-items-title'
      data-slot='firm-items'
      className='grid min-w-0 grid-cols-1 content-start gap-3 rounded-panel bg-panel px-panel py-5 shadow-panel'
    >
      <div className='flex items-baseline justify-between gap-3'>
        <h2 id='firm-items-title' className='text-label font-bold text-ink-1'>
          품목
        </h2>
        <span className='text-table text-ink-3'>{view.note}</span>
      </div>
      {view.bars.length === 0 ? (
        <p className='py-2 text-table text-ink-3'>품목을 받은 공고가 없어요</p>
      ) : (
        <ul className='grid grid-cols-1 gap-2'>
          {view.bars.map((bar) => (
            <li
              key={bar.key}
              className='grid grid-cols-[5rem_minmax(0,1fr)_4rem] items-center gap-3 text-table'
            >
              <span
                className={cn('truncate font-semibold', bar.unknown ? 'text-ink-3' : 'text-ink-1')}
              >
                {bar.label}
              </span>
              <span aria-hidden className='h-2.5 overflow-hidden rounded-chip bg-surface'>
                <span
                  className={cn(
                    'block h-full rounded-chip',
                    // 시안 core9: 품목은 진한 면, 모름은 회색이다.
                    bar.unknown ? 'bg-ink-3' : 'bg-ink-1'
                  )}
                  style={{ width: `${bar.percent}%` }}
                />
              </span>
              <span className='text-right text-ink-1 tabular-nums'>{bar.countText}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
