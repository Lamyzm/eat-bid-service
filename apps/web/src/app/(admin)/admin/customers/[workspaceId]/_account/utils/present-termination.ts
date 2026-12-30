/**
 * @module 책임: 계정 끄기 창의 값과 판정을 소유한다. 고른 날에 남는 만료일과, 폼 값이 보낼 수 있는 명령이 되는지를 정한다. 되돌릴 수 없는
 * 명령이라 단추와 Enter 제출이 같은 판정을 쓰도록 한 곳에 둔다.
 */
import type { Temporal } from '@eatbid/domain';

import type {
  AccountPassTerminationPoint,
  AccountPassTerminationReason,
  terminateAccountPass
} from '@/api/operator';

/** 끄는 때다. `on`은 달력으로 고른 날이다. */
export type TerminationChoice = 'now' | 'on';

/** 끄는 때 칩과 달력은 한 질문(언제)이라 한 값으로 둔다. */
export interface TerminationValues {
  readonly point: {
    readonly choice: TerminationChoice;
    readonly on: Temporal.PlainDate | null;
  };
  readonly reason: AccountPassTerminationReason | null;
  readonly memo: string;
  readonly confirm: string;
}

/** 고른 때를 명령으로 옮긴다. `날짜 고르기`인데 날을 고르지 않았으면 아직 없다. */
function terminationPointOf(point: TerminationValues['point']): AccountPassTerminationPoint | null {
  if (point.choice === 'now') return { kind: 'now' };
  return point.on === null ? null : { kind: 'on', expiresOn: point.on.toString() };
}

type TerminateCommand = Parameters<typeof terminateAccountPass>[1];

/**
 * 폼 값이 보낼 수 있는 명령이면 그 명령이고, 아니면 없다. 끄기는 되돌릴 수 없어 사유를 골라야 하고, `기타` 사유는 메모가 있어야 하며,
 * 고객 번호를 그대로 적어야 한다. 손에 익은 대로 다른 고객의 계정을 끄는 실수를 막는 확인이다.
 */
export function terminationCommandOf(
  values: TerminationValues,
  workspaceId: string
): TerminateCommand | null {
  const point = terminationPointOf(values.point);
  const memo = values.memo.trim();
  const confirm = values.confirm.trim();
  if (point === null || values.reason === null || confirm !== workspaceId) return null;
  if (values.reason === 'other' && memo === '') return null;
  return {
    confirmWorkspaceId: confirm,
    point,
    reason: values.reason,
    ...(memo === '' ? {} : { memo })
  };
}
