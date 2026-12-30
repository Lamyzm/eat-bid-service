/**
 * @module 책임: 이 화면에서 방금 연장한 고객을 같은 조건을 보는 동안 누른 자리에 그대로 둔다. 연장하면 만료일이 멀어져 차례가 바뀌거나 거른
 * 목록에서 빠진다. 그때 아래 줄이 올라오면 이어서 누른 단추가 다른 고객의 것이 된다.
 */
import type { OperatorAccountPass, OperatorCustomerSummary } from '@/api/operator';

export interface PinnedRow {
  /** 누를 때 보이던 자리(0부터)다. */
  readonly index: number;
  /** 다시 읽은 목록에 없을 때 대신 보일 줄이다. null이면 목록에 없을 때 함께 빠진다. */
  readonly held: OperatorCustomerSummary | null;
}

/** 다시 읽은 줄에서 붙박이를 뺀 나머지는 서버 차례를 지키고, 붙박이는 누를 때의 자리에 끼운다. */
export function placeRows(
  items: readonly OperatorCustomerSummary[],
  pins: ReadonlyMap<string, PinnedRow>
): readonly OperatorCustomerSummary[] {
  if (pins.size === 0) return items;
  const fresh = new Map(items.map((item) => [item.workspaceId, item]));
  const placed = items.filter((item) => !pins.has(item.workspaceId));
  const ordered = [...pins].toSorted(([, left], [, right]) => left.index - right.index);
  for (const [workspaceId, pin] of ordered) {
    const row = fresh.get(workspaceId) ?? pin.held;
    if (row !== null) placed.splice(Math.min(pin.index, placed.length), 0, row);
  }
  return placed;
}

/**
 * 연장 명령이 돌려준 이용권 판으로 그 고객의 줄을 새로 만든다. 거른 목록에서 빠져 다시 읽을 수 없는 동안에도 새 만료일과 취소가 보인다.
 * 개월 수로 하는 연장은 가장 짧아도 한 달이라 `이용 중`이다.
 */
export function extendedSummary(
  customer: OperatorCustomerSummary,
  accountPass: OperatorAccountPass
): OperatorCustomerSummary {
  const event = accountPass.events[0];
  if (event === undefined || event.nextEndsAt === null) return customer;
  if (event.kind !== 'granted' && event.kind !== 'extended') return customer;
  const pass = accountPass.passes.find((row) => row.accountPassId === event.accountPassId);
  return {
    ...customer,
    pass: {
      ...customer.pass,
      state: 'active',
      endsAt: event.nextEndsAt,
      latestEvent: {
        kind: event.kind,
        accountPassId: event.accountPassId,
        occurredAt: event.occurredAt,
        previousEndsAt: event.previousEndsAt,
        nextEndsAt: event.nextEndsAt,
        cancelableUntil: pass?.cancelableUntil ?? null
      }
    }
  };
}
