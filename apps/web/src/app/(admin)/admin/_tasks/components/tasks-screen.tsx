/**
 * @module 책임: 할 일 화면을 조립한다 — 종류를 고르지 않으면 0건이 아닌 묶음을 README §5.1 순서로, 종류를 고르면 그 종류 전체를 쪽으로
 * 보인다(admin-ia spec §1.2, #701). 이 화면은 가는 곳만 알리고 이용권·기록을 쓰지 않는다.
 */
import { Temporal } from '@eatbid/domain';
import Link from 'next/link';

import type { OperatorTaskKind, OperatorTaskListRead } from '@/api/operator';
import { EmptyState } from '@/shared/ui/empty-state';
import { Icons } from '@/shared/ui/icons';
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';

import { asOfText, TASK_GROUP_TEXT } from '../utils/present-task';
import { TaskGroup } from './task-group';
import { TaskPagination } from './task-pagination';

const TITLE_ID = 'tasks-title';

interface TasksScreenProps {
  readonly read: OperatorTaskListRead;
  readonly kind: OperatorTaskKind | null;
}

export function TasksScreen({ read, kind }: TasksScreenProps) {
  const title = kind === null ? '할 일' : TASK_GROUP_TEXT[kind].title;
  if (read.kind === 'forbidden') {
    return (
      <PageFrame width='wide' labelledBy={TITLE_ID} slot='admin-tasks'>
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
  return (
    <PageFrame width='wide' labelledBy={TITLE_ID} slot='admin-tasks' className='gap-6 pt-5'>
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
              aside={asOfText(response.asOf, today)}
            />
          </div>
        </div>
        {kind === null ? null : (
          <p className='ps-12 text-label text-ink-3'>{TASK_GROUP_TEXT[kind].criterion}</p>
        )}
      </div>
      {groups.length === 0 || (picked !== null && picked !== undefined && picked.count === 0) ? (
        <EmptyState title='할 일 없음' />
      ) : (
        groups.map((group) => (
          <TaskGroup
            key={group.kind}
            kind={group.kind}
            count={group.count}
            items={group.items}
            today={today}
            headed={kind === null}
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
        ))
      )}
    </PageFrame>
  );
}
