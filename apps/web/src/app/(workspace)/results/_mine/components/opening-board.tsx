/**
 * @module 책임: 결과 `내 공고` 머리 개표판(#1143, 시안 A 아침 개표판)을 그린다 — 왼쪽은 그날 제목·열린 내 공고 수·결과 말별 줄 수,
 * 오른쪽은 시각 축에 사업장 줄 하나하나를 모양으로 쌓은 칸과 오늘이면 파란 지금 선. 무엇을 그릴지는 `present-opening-board`가 정한다.
 */
import type { CSSProperties } from 'react';

import { RowMark, type RowMarkKind } from '@/entities/row-mark/components/row-mark';
import { cn } from '@/shared/lib/cn';
import { AnswerNumber } from '@/shared/ui/answer-number';

import type { OpeningBoardView } from '../utils/present-opening-board';

import './opening-board.css';

/**
 * 모양 뜻이다. 결과 말 일곱을 하나씩 적는다 — 모양을 나눠 쓰는 둘(유찰·결과 모름은 막대 원, 명단 나오기 전·개찰 전은 점선 원)도
 * 이름을 묶지 않는다.
 */
const LEGEND: readonly { readonly mark: RowMarkKind; readonly label: string }[] = [
  { mark: 'my-win', label: '낙찰' },
  { mark: 'above-floor', label: '하한 위' },
  { mark: 'under-floor', label: '하한미달' },
  { mark: 'failed', label: '유찰' },
  { mark: 'result-unknown', label: '결과 모름' },
  { mark: 'roster-waiting', label: '명단 나오기 전' },
  { mark: 'before-opening', label: '개찰 전' }
];

function Legend() {
  return (
    <ul aria-label='모양 뜻' className='flex flex-wrap gap-x-3 gap-y-1 text-label text-ink-2'>
      {LEGEND.map((entry) => (
        <li key={entry.label} className='flex items-center gap-1'>
          <span aria-hidden className='inline-flex'>
            <RowMark kind={entry.mark} />
          </span>
          {entry.label}
        </li>
      ))}
    </ul>
  );
}

export function OpeningBoard({
  view,
  showLines
}: {
  readonly view: OpeningBoardView;
  /** 사업장이 둘 이상인 계정만 사업장 줄 수를 말한다. 하나면 공고 수와 같다. */
  readonly showLines: boolean;
}) {
  return (
    <section
      data-slot='opening-board'
      aria-labelledby='opening-board-title'
      className='opening-board mx-2 mt-3 rounded-summary border border-line bg-panel max-sm:mx-1 max-sm:mt-2'
    >
      <div className='flex flex-col gap-3 border-r border-line px-5 py-4 max-md:border-r-0 max-md:border-b max-sm:px-4'>
        <h3 id='opening-board-title' className='text-heading font-bold text-ink-1'>
          {view.title}
        </h3>
        <div className='flex flex-col gap-0.5'>
          <p className='text-label text-ink-2'>
            {view.today ? '오늘 개찰하는 내 공고' : '개찰한 내 공고'}
          </p>
          <AnswerNumber value={{ kind: 'value', number: view.notices, unit: '건' }} />
          {showLines ? <p className='text-label text-ink-3'>사업장별로는 {view.lines}</p> : null}
          {/* 그림 위 지금 선은 눈으로만 보인다. 낭독기에는 같은 시각을 글로 준다. */}
          {view.now === null ? null : <p className='sr-only'>{view.now.label}</p>}
        </div>
        {/* `dl`은 역할이 없어 이름이 붙지 않는다. 이름은 감싼 group이 갖는다. */}
        <div role='group' aria-label='결과별 사업장 줄'>
          <dl className='grid grid-cols-2 gap-x-3 gap-y-2 rounded-control bg-surface px-4 py-3'>
            {view.cells.map((cell) => (
              <div key={cell.key} className='flex min-w-0 flex-col'>
                <dt className='truncate text-label text-ink-2'>{cell.label}</dt>
                <dd
                  className={cn(
                    'text-label font-bold text-ink-1 tabular-nums',
                    cell.danger && 'text-danger'
                  )}
                >
                  {cell.count}
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <Legend />
      </div>
      <div className='min-w-0 px-6 pt-4 pb-2 max-sm:px-4'>
        {/* 모양 칸은 눈으로 보는 그림이다. 같은 사실은 왼쪽 줄 수와 아래 목록이 글로 말한다. */}
        <div className='opening-board-axis' aria-hidden>
          {view.columns.map((column) => (
            <div
              key={column.time}
              className='opening-board-col'
              style={{ left: `${column.left}%` }}
            >
              <span className='text-label font-bold whitespace-nowrap text-ink-1 tabular-nums'>
                {column.lines}줄
              </span>
              <div className='flex items-end gap-0.5'>
                {column.stacks.map((chunk) => (
                  <div key={chunk[0]?.key} className='opening-board-stack'>
                    {chunk.map((entry) => (
                      <RowMark key={entry.key} kind={entry.mark} />
                    ))}
                  </div>
                ))}
              </div>
            </div>
          ))}
          {view.now === null ? null : (
            <div className='opening-board-now-track'>
              <div
                className='opening-board-now'
                style={{ '--at': `${view.now.left}%` } as CSSProperties}
              >
                <i className='bg-brand' />
                <span className='absolute -top-5 left-0 -translate-x-1/2 text-label font-bold whitespace-nowrap text-brand-strong tabular-nums'>
                  {view.now.label}
                </span>
              </div>
            </div>
          )}
        </div>
        <div className='opening-board-ticks text-label text-ink-3 tabular-nums' aria-hidden>
          {view.ticks.map((tick) => (
            <span key={tick.label} style={{ left: `${tick.left}%` }}>
              {tick.label}
            </span>
          ))}
        </div>
        <p className='opening-board-note pt-1 pb-2 text-label text-ink-3'>
          {showLines
            ? '모양 하나는 사업장 한 곳이 넣은 공고 한 건이에요.'
            : '모양 하나는 공고 한 건이에요.'}
          {view.peak === null ? '' : ` ${view.peak}`}
          {view.cut === null
            ? ''
            : ` 전체 ${view.cut.total} 가운데 ${view.cut.shown}까지만 보여 드려요.`}
        </p>
      </div>
    </section>
  );
}

/** 첫 읽기 동안 개표판과 같은 칸(왼쪽 글 단·고정 높이 축·눈금·두 줄 문장)을 잡는다. 장부가 들어와도 아래 칸이 밀리지 않는다. */
export function OpeningBoardSkeleton() {
  return (
    <div
      data-slot='opening-board'
      className='opening-board mx-2 mt-3 rounded-summary border border-line bg-panel max-sm:mx-1 max-sm:mt-2'
    >
      <div className='flex flex-col gap-3 border-r border-line px-5 py-4 max-md:border-r-0 max-md:border-b max-sm:px-4'>
        <span className='text-heading'>&nbsp;</span>
        <div className='flex flex-col gap-0.5'>
          <span className='text-label'>&nbsp;</span>
          <span className='text-value font-bold'>&nbsp;</span>
          <span className='text-label'>&nbsp;</span>
        </div>
        <div className='grid grid-cols-2 gap-x-3 gap-y-2 rounded-control bg-surface px-4 py-3'>
          {[0, 1, 2, 3, 4, 5, 6].map((index) => (
            <span key={index} className='flex flex-col text-label'>
              <span>&nbsp;</span>
              <span>&nbsp;</span>
            </span>
          ))}
        </div>
        <Legend />
      </div>
      <div className='min-w-0 px-6 pt-4 pb-2 max-sm:px-4'>
        <div className='opening-board-axis' />
        <div className='opening-board-ticks' />
        <p className='opening-board-note pt-1 pb-2 text-label'>&nbsp;</p>
      </div>
    </div>
  );
}
