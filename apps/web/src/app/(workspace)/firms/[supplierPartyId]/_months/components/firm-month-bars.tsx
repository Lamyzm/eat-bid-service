/**
 * @module 책임: 달마다 넣은 공고와 낙찰 판 — 달마다 넣은 공고 회색 막대(위에 건수, 낙찰 있는 달은 파랑 점), 아래 달 이름·낙찰 수 두 줄 — 과 같은
 * 숫자의 숨은 표를 그린다.
 *
 * 막대는 누를 것이 없어 그림(`aria-hidden`)으로 두고 숫자는 숨은 표가 낭독기에 준다 — 그림을 `role=img` 하나로 감싸면 달마다 숫자가 사라진다.
 */
import type { CSSProperties } from 'react';

import type { FirmMonthsView } from '@/app/(workspace)/firms/[supplierPartyId]/_utils/firm-view';

const BAR_AREA_PX = 160;

export function FirmMonthBars({ view }: { readonly view: FirmMonthsView }) {
  const columns = {
    gridTemplateColumns: `2.25rem repeat(${view.bars.length}, minmax(1.5rem, 1fr))`
  } as CSSProperties;
  return (
    <section
      aria-labelledby='firm-months-title'
      data-slot='firm-months'
      className='grid min-w-0 grid-cols-1 content-start gap-3 rounded-panel bg-panel px-panel py-5 shadow-panel'
    >
      <div className='flex items-baseline justify-between gap-3'>
        <h2 id='firm-months-title' className='text-label font-bold text-ink-1'>
          달마다 넣은 공고와 낙찰
        </h2>
        <span className='text-table text-ink-3'>넣은 공고 {view.totalText}</span>
      </div>
      {/* 좁은 폭에서 2년(24달)은 달 칸이 1.5rem 아래로 줄지 않고 판 안에서 옆으로 민다 — 화면 전체가 옆으로 밀리지 않는다. */}
      <div aria-hidden className='overflow-x-auto'>
        <div className='grid gap-y-1 text-table tabular-nums' style={columns}>
          <span />
          {view.bars.map((bar) => (
            <div
              key={bar.key}
              className='flex flex-col items-center justify-end gap-1'
              style={{ height: BAR_AREA_PX }}
            >
              {/* 낙찰이 있는 달만 막대 위에 파랑 점을 단다 — 막대는 회색이라 화면에서 가장 무겁지 않고, 눈은 낙찰 달로 간다(총괄 12-17). */}
              {bar.wonCount > 0 ? <span className='size-2 rounded-full bg-brand' /> : null}
              <span className='font-semibold text-ink-2'>{bar.auctionCount}</span>
              <span
                className='w-3/5 max-w-12 rounded-t-chip bg-ink-3 opacity-40'
                style={{
                  height:
                    view.max === 0
                      ? 0
                      : Math.max(
                          bar.auctionCount === 0 ? 0 : 2,
                          (bar.auctionCount / view.max) * (BAR_AREA_PX - 40)
                        )
                }}
              />
            </div>
          ))}
          <span className='border-t border-line pt-1 text-ink-3'>공고</span>
          {view.bars.map((bar) => (
            <span
              key={bar.key}
              className='truncate border-t border-line pt-1 text-center text-ink-3'
            >
              {bar.label}
            </span>
          ))}
          <span className='text-ink-3'>낙찰</span>
          {view.bars.map((bar) => (
            <span
              key={bar.key}
              className={
                bar.wonCount > 0
                  ? 'text-center font-bold text-brand-strong'
                  : 'text-center text-ink-3'
              }
            >
              {bar.wonCount}
            </span>
          ))}
        </div>
      </div>
      <table className='sr-only'>
        <caption>달마다 넣은 공고와 낙찰</caption>
        <thead>
          <tr>
            <th scope='col'>달</th>
            <th scope='col'>넣은 공고</th>
            <th scope='col'>낙찰</th>
          </tr>
        </thead>
        <tbody>
          {view.bars.map((bar) => (
            <tr key={bar.key}>
              <th scope='row'>{bar.key}</th>
              <td>{bar.auctionCount}건</td>
              <td>{bar.wonCount}건</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
