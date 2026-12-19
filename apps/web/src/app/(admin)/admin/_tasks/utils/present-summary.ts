/**
 * @module 책임: 할 일 첫 화면 머리 아래 요약 네 칸(남은 할 일·이용 중 고객·7일 안에 만료·마지막 수집)을 이미 읽은 운영 응답 셋에서 만든다
 * (운영자 화면 A안, #1144). 새 판정을 만들지 않고 각 응답이 이미 센 수를 옮긴다.
 */
import { Temporal } from '@eatbid/domain';

import type {
  CollectionBoardRead,
  OperatorCustomerListRead,
  OperatorTaskListV1Response
} from '@/api/operator';

import { ACTIVE_CUSTOMERS_ROUTE, type CustomerListRoute } from '@/routing/admin';
import { agoText } from '@/shared/lib/elapsed-text';

import { taskListHref, type TaskRoute } from '@/app/(admin)/admin/_utils/task-search';

export interface TaskSummaryCell {
  readonly term: string;
  readonly value: string;
  /** 그 수를 센 목록이다. 칸을 누르면 같은 수가 보이는 화면으로 간다. 남은 할 일은 이 화면이라 없다. */
  readonly href: CustomerListRoute | TaskRoute | '/admin/collection' | null;
}

/** 권한이 그사이 빠지면 수를 모른다. 0으로 쓰면 고객이 없다고 읽히므로 줄표다. */
const UNKNOWN = '–';

/**
 * 마지막 수집은 모드마다 마지막으로 건수가 있던 회차 시각 가운데 가장 늦은 것이다(수집 관제의 `lastProductiveAt`과 같은 정의). 빈 회차를
 * 수집으로 세면 원천이 멈춘 동안에도 `방금`이 된다.
 */
export function lastCollectedText(board: CollectionBoardRead): string {
  if (board.kind !== 'board') return UNKNOWN;
  const { sources, observedAt } = board.response;
  const latest = sources
    .map((source) => source.lastProductiveAt)
    .filter((at): at is string => at !== null)
    .reduce<string | null>(
      (late, at) =>
        late === null ||
        Temporal.Instant.compare(Temporal.Instant.from(at), Temporal.Instant.from(late)) > 0
          ? at
          : late,
      null
    );
  return latest === null ? '아직 없음' : agoText(latest, observedAt);
}

export function taskSummaryCells(
  tasks: OperatorTaskListV1Response,
  customers: OperatorCustomerListRead,
  board: CollectionBoardRead
): readonly TaskSummaryCell[] {
  const remaining = tasks.groups.reduce((sum, group) => sum + group.count, 0);
  const expiring = tasks.groups.find((group) => group.kind === 'expiring')?.count ?? 0;
  return [
    { term: '남은 할 일', value: `${remaining}건`, href: null },
    {
      term: '이용 중 고객',
      // 고객 목록 `이용 중` 칩과 같은 수다. 칸을 누르면 그 칩이 켜진 목록으로 가므로 두 수가 어긋나지 않는다.
      value: customers.kind === 'customers' ? `${customers.response.counts.active}곳` : UNKNOWN,
      href: ACTIVE_CUSTOMERS_ROUTE
    },
    { term: '7일 안에 만료', value: `${expiring}곳`, href: taskListHref('expiring') },
    { term: '마지막 수집', value: lastCollectedText(board), href: '/admin/collection' }
  ];
}
