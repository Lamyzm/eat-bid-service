/**
 * @module 책임: 할 일 첫 화면 머리 아래 요약 네 칸을 그린다. 칸마다 이름 한 줄과 수 하나이고, 수를 센 목록이 있으면 칸 전체가 그 목록으로
 * 가는 링크다(운영자 화면 A안, #1144).
 */
import Link from 'next/link';

import type { TaskSummaryCell } from '../utils/present-summary';

const CELL = 'grid gap-0.5 rounded-panel border border-line bg-panel px-4 py-3';

function CellBody({ cell, first }: { readonly cell: TaskSummaryCell; readonly first: boolean }) {
  return (
    <>
      <span className='text-label text-ink-3'>{cell.term}</span>
      {/* 남은 할 일이 이 화면의 답이라 그 수만 크게 둔다. */}
      <span
        className={
          first
            ? 'text-value font-bold text-ink-1 tabular-nums'
            : 'text-title font-bold text-ink-1 tabular-nums'
        }
      >
        {cell.value}
      </span>
    </>
  );
}

export function TaskSummary({ cells }: { readonly cells: readonly TaskSummaryCell[] }) {
  return (
    <ul data-slot='task-summary' className='grid list-none grid-cols-2 gap-3 lg:grid-cols-4'>
      {cells.map((cell, index) =>
        cell.href === null ? (
          <li key={cell.term} className={CELL}>
            <CellBody cell={cell} first={index === 0} />
          </li>
        ) : (
          <li key={cell.term} className='grid'>
            <Link
              href={cell.href}
              className={`${CELL} pressable content-start hover:bg-press focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none`}
            >
              <CellBody cell={cell} first={index === 0} />
            </Link>
          </li>
        )
      )}
    </ul>
  );
}
