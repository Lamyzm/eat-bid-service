/**
 * @module 책임: 할 일 화면을 조립한다 — 종류를 고르지 않으면 머리·요약 네 칸·0건이 아닌 묶음을 한 판에 README §5.1 순서로, 종류를 고르면
 * 그 종류 전체를 쪽으로 보인다(운영자 화면 A안 '할 일 먼저', #1144·#701). 이 화면은 가는 곳만 알리고 이용권·기록을 쓰지 않는다.
 */
import { Temporal } from '@eatbid/domain';
import Link from 'next/link';

import type { OperatorTaskKind, OperatorTaskListRead } from '@/api/operator';
import { EmptyState } from '@/shared/ui/empty-state';
import { Icons } from '@/shared/ui/icons';
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';

import { asOfText, TASK_GROUP_TEXT } from '../utils/present-task';
import type { TaskSummaryCell } from '../utils/present-summary';
import { TaskGroup } from './task-group';
import { TaskPagination } from './task-pagination';
import { TaskSummary } from './task-summary';

const TITLE_ID = 'tasks-title';
/** 첫 화면 묶음마다 보이는 줄 수다. 다섯 묶음이 한 화면 안에서 끝나야 아침에 무엇이 남았는지 한눈에 본다. */
const OVERVIEW_ROWS = 5;

interface TasksScreenProps {
  readonly read: OperatorTaskListRead;
  readonly kind: OperatorTaskKind | null;
  /** 첫 화면에서만 있다. 종류 하나를 보는 화면은 요약을 그리지 않는다. */
  readonly summary: readonly TaskSummaryCell[] | null;
}

export function TasksScreen({ read, kind, summary }: TasksScreenProps) {
  const title = kind === null ? '할 일' : TASK_GROUP_TEXT[kind].title;
  if (read.kind === 'forbidden') {
    return (
      <PageFrame width='panels' labelledBy={TITLE_ID} slot='admin-tasks'>
        <PageHeader id={TITLE_ID} title={title} />
        <p className='text-body text-ink-2'>이 화면을 볼 권한이 없어요</p>
      </PageFrame>
    );
  }
  const { response } = read;
  // 지남·오늘은 서버가 판정한 날로 잰다. 화면이 시계를 읽지 않는다.
  const today = Temporal.PlainDate.from(response.today);
  const groups =
    kind === null ? response.groups.filter((group) => group.count > 0) : response.groups;
  const picked = kind === null ? null : groups[0];
  const empty =
    groups.length === 0 || (picked !== null && picked !== undefined && picked.count === 0);
  return (
    <PageFrame width='panels' labelledBy={TITLE_ID} slot='admin-tasks' className='gap-4 pt-5'>
      <div className='grid gap-1'>
        <div className='flex items-center gap-2'>
          {/* 돌아가는 단추는 고객 화면·수집 상세와 같은 꼴이다. 읽는 이름은 돌아갈 화면 이름이다. */}
          {kind === null ? null : (
            <Link
              href='/admin'
              aria-label='할 일'
              className='pressable grid size-10 shrink-0 place-items-center rounded-control text-ink-3 hover:bg-press focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none'
            >
              <Icons.chevronLeft aria-hidden className='size-5' />
            </Link>
          )}
          <div className='min-w-0 flex-1'>
            <PageHeader
              id={TITLE_ID}
              title={picked === null || picked === undefined ? title : `${title} ${picked.count}`}
              aside={
                <span className='flex flex-wrap items-baseline gap-x-3'>
                  <span>{asOfText(response.asOf, today)}</span>
                  <span className='font-medium'>처리하면 목록에서 사라져요</span>
                </span>
              }
            />
          </div>
        </div>
        {kind === null ? null : (
          <p className='ps-12 text-label text-ink-3'>{TASK_GROUP_TEXT[kind].criterion}</p>
        )}
      </div>
      {summary === null ? null : <TaskSummary cells={summary} />}
      {empty ? (
        <EmptyState title='할 일 없음' />
      ) : (
        <section
          aria-label='할 일 목록'
          data-slot='task-list'
          className='@container rounded-panel border border-line bg-panel'
        >
          {/* 넓은 창에서는 묶음이 여러 단으로 흐른다. 한 단이 창 끝까지 늘어나면 단추가 대상에서 멀어진다. 단 하나가 이름·판단 재료·단추로
              서는 폭(약 44rem)을 넘으면 다음 단을 연다 — 1920 PC부터 두 단이다. */}
          <div
            className={
              kind === null
                ? '[column-rule:1px_solid_var(--color-line)] @min-[88rem]:columns-2 @min-[88rem]:gap-0 @min-[132rem]:columns-3 @min-[176rem]:columns-4'
                : undefined
            }
          >
            {groups.map((group) => (
              <TaskGroup
                key={group.kind}
                kind={group.kind}
                count={group.count}
                items={group.items}
                today={today}
                overview={kind === null}
                limit={kind === null ? OVERVIEW_ROWS : undefined}
                footer={
                  kind === null || group.count <= response.pageSize ? undefined : (
                    <TaskPagination
                      kind={group.kind}
                      page={response.page}
                      pageSize={response.pageSize}
                      total={group.count}
                    />
                  )
                }
              />
            ))}
          </div>
        </section>
      )}
    </PageFrame>
  );
}
