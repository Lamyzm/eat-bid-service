/**
 * @module 책임: 할 일 한 종류의 묶음(머리·수·줄 목록)을 그린다. 줄마다 대상과 판단 재료를 한 줄로 두고 끝에 그 일을 하는 화면으로 가는
 * 단추 하나를 둔다(운영자 화면 A안 '할 일 먼저', #1144). 처리하면 사실이 바뀌어 다음에 읽을 때 줄이 빠진다 — 이 화면은 쓰지 않는다.
 */
import type { Temporal } from '@eatbid/domain';
import Link from 'next/link';
import type { ReactNode } from 'react';

import type { OperatorTask, OperatorTaskKind } from '@/api/operator';
import { cn } from '@/shared/lib/cn';
import { buttonVariants } from '@/shared/ui/button';

import { taskListHref } from '@/app/(admin)/admin/_utils/task-search';
import { TASK_GROUP_TEXT, taskRow, type TaskRow } from '../utils/present-task';

interface TaskGroupProps {
  readonly kind: OperatorTaskKind;
  readonly count: number;
  readonly items: readonly OperatorTask[];
  readonly today: Temporal.PlainDate;
  /**
   * 첫 화면 묶음이면 머리를 그리고 앞 몇 줄만 보인다. 종류 하나만 보는 화면이면 머리가 이미 화면 제목이라 묶음 머리를 숨기고, 넓은
   * 창에서는 줄이 여러 단으로 흐른다.
   */
  readonly overview: boolean;
  /** 첫 화면에서 묶음마다 보이는 줄 수다. 넘친 줄은 `N건 더 보기`로 그 종류 전체 목록을 연다. */
  readonly limit?: number;
  /** 목록 아래(쪽 나누기)다. */
  readonly footer?: ReactNode;
}

function TaskLine({ row, lead }: { readonly row: TaskRow; readonly lead: boolean }) {
  // 내용(그 일의 까닭)과 마지막 연락은 따로 잇는다. 하나로 합쳐 빈 쪽을 다른 글로 메우면 내용이 없는 줄과 연락이 없는 줄이 같은 말이 된다.
  const facts = [
    row.content === '–' ? null : row.content,
    row.lastContact === '–' ? '마지막 연락 없음' : `마지막 연락 ${row.lastContact}`
  ]
    .filter((fact): fact is string => fact !== null)
    .join(' · ');
  return (
    <li
      className={cn(
        'grid break-inside-avoid grid-cols-[minmax(10rem,16rem)_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-2.5',
        lead ? null : 'border-t border-line'
      )}
    >
      <div className='grid min-w-0'>
        <b className='truncate text-label font-bold text-ink-1'>{row.name}</b>
        <span className='line-clamp-2 text-table break-keep text-ink-3 tabular-nums'>
          {row.who} ·{' '}
          <span className={cn(row.overdue && 'font-semibold text-caution')}>{row.date}</span>
        </span>
      </div>
      <p className='line-clamp-2 text-table break-keep text-ink-2'>{facts}</p>
      {/* 단추 글이 줄마다 같으므로 읽는 이름에 대상을 앞세운다. 쓰기는 간 화면의 기존 동작이 한다. */}
      <Link
        href={row.href}
        aria-label={`${row.name} ${row.action}`}
        className={buttonVariants({ variant: row.primary ? 'default' : 'neutral', size: 'md' })}
      >
        {row.action}
      </Link>
    </li>
  );
}

export function TaskGroup({ kind, count, items, today, overview, limit, footer }: TaskGroupProps) {
  const { title } = TASK_GROUP_TEXT[kind];
  const titleId = `task-group-${kind}`;
  const shown = limit === undefined ? items : items.slice(0, limit);
  const more = count - shown.length;
  return (
    <section aria-labelledby={titleId} data-slot='task-group' className='break-inside-avoid'>
      {overview ? (
        <h2
          id={titleId}
          className='flex items-baseline gap-2 px-4 pt-4 pb-2 text-label font-bold text-ink-1'
        >
          {title}
          <span className='text-table font-semibold text-ink-3 tabular-nums'>{count}</span>
        </h2>
      ) : (
        <h2 id={titleId} className='sr-only'>
          {title}
        </h2>
      )}
      <ul
        className={cn(
          'list-none',
          !overview &&
            '[column-rule:1px_solid_var(--color-line)] @min-[88rem]:columns-2 @min-[88rem]:gap-0 @min-[176rem]:columns-3'
        )}
      >
        {shown.map((item, index) => {
          const row = taskRow(item, today);
          // 머리 없는 목록의 첫 줄은 판 테두리 바로 아래라 위 선을 긋지 않는다 — 두 줄로 겹쳐 보인다.
          return <TaskLine key={row.key} row={row} lead={!overview && index === 0} />;
        })}
        {overview && more > 0 ? (
          <li className='border-t border-line px-4 py-1.5'>
            {/* 보이는 글은 시안대로 짧게 두고, 읽는 이름에 묶음 이름을 붙여 어느 목록의 나머지인지 말한다. */}
            <Link
              href={taskListHref(kind)}
              aria-label={`${title} ${more}건 더 보기`}
              className='inline-flex min-h-9 items-center rounded-control px-1 text-table font-semibold text-brand-strong hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none'
            >
              {more}건 더 보기
            </Link>
          </li>
        ) : null}
      </ul>
      {footer}
    </section>
  );
}
