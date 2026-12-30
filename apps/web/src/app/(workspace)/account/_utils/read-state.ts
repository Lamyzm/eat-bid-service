/** @module 책임: 내 계정의 칸이 고를 읽기 상태의 꼴을 정한다. 화면은 이것을 `switch`로만 고르고 조회의 boolean을 다시 조합하지 않는다. */
import type { UseQueryResult } from '@tanstack/react-query';

export type ReadState<Value> =
  | { readonly kind: 'pending' }
  | { readonly kind: 'ready'; readonly value: Value }
  | { readonly kind: 'failed'; readonly retry: () => void };

/** 이미 받은 값이 있으면 다시 읽다 실패해도 그 값을 계속 보인다. */
export function readStateOf<Value>(
  query: Pick<UseQueryResult<Value>, 'data' | 'isError' | 'refetch'>
): ReadState<Value> {
  if (query.data !== undefined) return { kind: 'ready', value: query.data };
  if (query.isError) return { kind: 'failed', retry: () => void query.refetch() };
  return { kind: 'pending' };
}

/** 응답에서 칸이 쓰는 값 하나만 뽑는다. 읽는 중과 실패는 그대로 넘긴다. */
export function mapRead<Value, Next>(
  state: ReadState<Value>,
  pick: (value: Value) => Next
): ReadState<Next> {
  return state.kind === 'ready' ? { kind: 'ready', value: pick(state.value) } : state;
}

/** 칸에 곁들이는 값이다. 아직 없으면(읽는 중이거나 못 읽음) null이고, 칸은 모르는 값의 표시(`–`)를 둔다. */
export function valueOrNull<Value>(state: ReadState<Value>): Value | null {
  return state.kind === 'ready' ? state.value : null;
}
