/**
 * @module 책임: 운영 영역의 입구 `/admin`인 할 일 route다 — 주소의 종류·쪽을 읽어 할 일(첫 화면이면 요약 재료도)을 서버에서 읽고
 * Suspense 안에서 화면을 조립한다(admin-ia spec §1.2, #701·#1144).
 */
import { redirect } from 'next/navigation';
import { createLoader } from 'nuqs/server';
import { Suspense } from 'react';

import {
  getCollectionBoardFromServer,
  listOperatorCustomersFromServer,
  listOperatorTasksFromServer
} from '@/api/operator/server';
import { constructMetadata } from '@/shell/site/metadata';
import { TasksScreen } from './_tasks/components/tasks-screen';
import { taskSummaryCells } from './_tasks/utils/present-summary';
import { TasksScreenSkeleton } from './_components/tasks-screen-skeleton';
import { normalizePage, taskListHref, taskSearchParsers } from './_utils/task-search';

export const metadata = constructMetadata({ title: '할 일' });

type Props = PageProps<'/admin'>;
const loadSearch = createLoader(taskSearchParsers);

async function TasksLoader({ searchParams }: Props) {
  const parsed = await loadSearch(searchParams);
  // 종류를 고르지 않은 화면은 묶음마다 앞 쪽뿐이라 쪽이 없다. 주소의 `page`가 남아도 첫 쪽으로 읽는다.
  const page = parsed.kind === null ? 1 : normalizePage(parsed.page);
  // 첫 화면 요약 네 칸은 고객 목록 수와 수집 보드를 함께 읽는다. 셋을 나란히 보내 할 일 하나를 읽는 시간 안에 끝낸다.
  const [read, customers, board] = await Promise.all([
    listOperatorTasksFromServer({ kind: parsed.kind, page }),
    parsed.kind === null ? listOperatorCustomersFromServer({}) : null,
    parsed.kind === null ? getCollectionBoardFromServer() : null
  ]);
  if (parsed.kind !== null && read.kind === 'tasks') {
    // 처리해서 줄이 줄면 북마크한 쪽이 끝을 넘을 수 있다. 빈 표 대신 마지막 쪽을 연다.
    const count = read.response.groups[0]?.count ?? 0;
    const last = Math.max(1, Math.ceil(count / read.response.pageSize));
    if (page > last) redirect(taskListHref(parsed.kind, last));
  }
  const summary =
    read.kind === 'tasks' && customers !== null && board !== null
      ? taskSummaryCells(read.response, customers, board)
      : null;
  return <TasksScreen read={read} kind={parsed.kind} summary={summary} />;
}

export default function AdminTasksPage(props: Props) {
  return (
    <Suspense fallback={<TasksScreenSkeleton />}>
      <TasksLoader {...props} />
    </Suspense>
  );
}
