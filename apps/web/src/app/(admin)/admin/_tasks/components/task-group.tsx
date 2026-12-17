/**
 * @module 책임: 할 일 한 종류의 묶음(머리·기준 한 줄·네 칸 표)을 그린다. 줄 전체가 그 일을 하는 화면으로 가는 링크이고, 머리 수는 그 종류
 * 전체 목록을 연다(admin-ia spec §1.2, #701). 모든 묶음이 같은 표 꼴이다 — 카드 격자는 50줄에서 무너진다(README §5.1).
 */
import type { Temporal } from '@eatbid/domain';
import Link from 'next/link';
import type { ReactNode } from 'react';

import type { OperatorTask, OperatorTaskKind } from '@/api/operator';
import { cn } from '@/shared/lib/cn';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { taskListHref } from '@/app/(admin)/admin/_utils/task-search';
import { TASK_GROUP_TEXT, taskRow } from '../utils/present-task';

interface TaskGroupProps {
  readonly kind: OperatorTaskKind;
  readonly count: number;
  readonly items: readonly OperatorTask[];
  readonly today: Temporal.PlainDate;
  /** 종류 하나만 보는 화면이면 머리가 이미 화면 제목이라 묶음 머리를 그리지 않는다. */
  readonly headed: boolean;
  /** 표 아래(쪽 나누기)다. */
  readonly footer?: ReactNode;
}

const HEAD = 'px-3 text-label font-medium text-ink-3';

export function TaskGroup({ kind, count, items, today, headed, footer }: TaskGroupProps) {
  const { title, criterion } = TASK_GROUP_TEXT[kind];
  const titleId = `task-group-${kind}`;
  return (
    <section aria-labelledby={titleId} data-slot='task-group' className='grid gap-2'>
      {headed ? (
        <div className='grid gap-0.5'>
          {/* 수 링크를 제목 밖에 둔다. 안에 두면 제목이 `새 고객4곳 모두 보기`로 읽힌다. */}
          <div className='flex items-baseline gap-2 text-body font-bold'>
            <h2 id={titleId}>{title}</h2>
            <Link
              href={taskListHref(kind)}
              aria-label={`${title} ${count}곳 모두 보기`}
              className='-my-1 inline-flex min-h-7 min-w-7 items-center justify-center rounded-chip px-1.5 text-brand-strong tabular-nums underline underline-offset-4 hover:bg-press focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none'
            >
              {count}
            </Link>
          </div>
          <p className='text-label text-ink-3'>{criterion}</p>
        </div>
      ) : (
        <h2 id={titleId} className='sr-only'>
          {title}
        </h2>
      )}
      <div className='rounded-panel border border-line bg-panel'>
        <Table className='table-fixed text-body' aria-labelledby={titleId}>
          <TableHeader>
            <TableRow className='hover:bg-transparent'>
              <TableHead scope='col' className={cn(HEAD, 'w-1/4')}>
                대상
              </TableHead>
              <TableHead scope='col' className={HEAD}>
                내용
              </TableHead>
              <TableHead scope='col' className={cn(HEAD, 'w-40')}>
                마지막 연락
              </TableHead>
              <TableHead scope='col' className={cn(HEAD, 'w-56')}>
                날짜
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => {
              const row = taskRow(item, today);
              return (
                <TableRow key={row.key} className='relative h-11'>
                  <TableCell className='px-3'>
                    {/* 링크의 가상 칸이 줄 전체를 덮어 어디를 눌러도 간다. 읽는 이름은 대상 하나라 줄마다 같은 말이 반복되지 않는다. */}
                    <Link
                      href={row.href}
                      className='flex min-w-0 items-baseline gap-2 outline-none after:absolute after:inset-0 focus-visible:after:rounded-control focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset'
                    >
                      <b className='min-w-0 truncate font-semibold'>{row.name}</b>
                      <span className='shrink-0 text-label text-ink-3 tabular-nums'>{row.who}</span>
                    </Link>
                  </TableCell>
                  <TableCell className='px-3 py-2 whitespace-normal text-ink-2'>
                    {/* 함께 넣은 고객 비율·나머지 수가 뒤에 붙어 길어진다. 잘라 버리면 판단 재료가 사라지므로 대상 칸을 줄이고 세 줄까지 감는다. */}
                    <span className='line-clamp-3 break-keep'>{row.content}</span>
                  </TableCell>
                  <TableCell className='px-3 text-ink-2 tabular-nums'>{row.lastContact}</TableCell>
                  <TableCell
                    className={cn(
                      'px-3 tabular-nums',
                      row.overdue ? 'font-semibold text-caution' : 'text-ink-2'
                    )}
                  >
                    {row.date}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        {/* 묶음은 앞 50줄만 싣는다. 넘친 줄이 있다는 것을 표 아래에서 말하지 않으면 운영자는 보이는 줄이 전부인 줄 안다. */}
        {headed && count > items.length ? (
          <div className='border-t border-line px-3 py-2'>
            <Link
              href={taskListHref(kind)}
              className='inline-flex min-h-9 items-center rounded-control px-1 text-label font-semibold text-brand-strong hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none'
            >
              {title} 전체 {count}곳 보기
            </Link>
          </div>
        ) : null}
        {footer}
      </div>
    </section>
  );
}
