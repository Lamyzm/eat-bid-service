/**
 * @module 책임: 오늘 개찰 띠(#975 A3) — 제목·수집 머리 자리·시각 축 위 결과 점(줄 앞 모양과 같은 모양)·지금 선·범례 건수 — 를 그린다.
 * 점 자리와 건수는 `present-today-band`가 정한다.
 */
import type { ReactNode } from 'react';

import { RowMark } from '@/entities/row-mark/components/row-mark';

import type { TodayBandView } from '../utils/present-today-band';
import { BAND_STACK } from '../utils/present-today-band';

/** 점 한 칸 높이(16 모양 + 간격 2)다. 띠 높이는 늘 상한 쌓임만큼이라 날마다 같다 — 점이 늘어도 아래 목록이 밀리지 않는다. */
const STEP = 18;

export function TodayBand({
  view,
  intake
}: {
  /** 띠를 아직 못 읽었으면 null이다. 같은 높이의 빈 자리만 둔다. */
  readonly view: TodayBandView | null;
  /** 수집 머리(갈래 글·들어옴 문장·멈춤)다. 띠 제목 줄 오른쪽에 선다. */
  readonly intake: ReactNode;
}) {
  return (
    <section aria-labelledby='today-band-title' data-slot='today-band' className='flex min-w-0 flex-1 flex-col gap-2'>
      <div className='flex flex-wrap items-center justify-between gap-x-3 gap-y-1'>
        <h2 id='today-band-title' className='text-label font-bold text-ink-1'>
          {view?.kind === 'dots' ? view.title : '오늘 개찰'}
        </h2>
        {intake}
      </div>
      {view?.kind === 'dots' ? (
        <>
          <p className='sr-only'>{view.summary}</p>
          <div aria-hidden='true' className='relative mx-2' style={{ height: BAND_STACK * STEP + 22 }}>
            <div className='absolute inset-x-0 border-b border-line' style={{ top: BAND_STACK * STEP + 2 }} />
            {view.now === null ? null : (
              <div
                className='absolute top-0 border-l border-dashed border-ink-3'
                style={{ left: `${view.now}%`, height: BAND_STACK * STEP + 2 }}
              />
            )}
            {view.columns.map((column) => (
              <div
                key={column.key}
                className='absolute flex -translate-x-1/2 flex-col-reverse items-center gap-0.5'
                style={{ left: `${column.left}%`, bottom: 22 }}
              >
                {column.marks.map((mark, index) => (
                  <RowMark key={index} kind={mark} />
                ))}
                {column.more === 0 ? null : (
                  <span className='text-table font-semibold text-ink-2'>+{column.more}</span>
                )}
              </div>
            ))}
            {view.ticks.map((tick) => (
              <span
                key={tick.label}
                className='absolute bottom-0 -translate-x-1/2 text-table text-ink-3 tabular-nums'
                style={{ left: `${tick.left}%` }}
              >
                {tick.label}
              </span>
            ))}
          </div>
          <ul aria-hidden='true' className='flex flex-wrap gap-x-3 gap-y-1 text-table text-ink-2'>
            {view.legend.map((entry) => (
              <li key={entry.kind} className='flex items-center gap-1'>
                <RowMark kind={entry.kind} />
                {entry.text}
              </li>
            ))}
            {view.now === null ? null : <li className='text-ink-3'>점선이 지금 시각이에요</li>}
          </ul>
        </>
      ) : (
        <p className='flex items-center text-label text-ink-2' style={{ minHeight: BAND_STACK * STEP + 22 }}>
          {view === null ? '' : view.text}
        </p>
      )}
    </section>
  );
}

