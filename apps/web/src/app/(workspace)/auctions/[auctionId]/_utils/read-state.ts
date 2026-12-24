/** @module 책임: 공고 상세의 칸이 고를 읽기 상태의 꼴을 정하고, 조회 결과를 그 꼴로 바꾸고, 두 읽기를 하나로 잇는다. */
export type ReadState<Value> =
  | { readonly kind: 'pending' }
  | {
      readonly kind: 'ready';
      readonly value: Value;
      /** 조건이나 사업장을 바꾸는 동안 앞 숫자를 보이는 중이다. */
      readonly refreshing: boolean;
    }
  | { readonly kind: 'failed'; readonly retry: () => void };

/** 받아 둔 값이 있으면 다시 읽다 실패해도 그 값을 보인다. */
export function readOf<Value>(query: {
  readonly data: Value | undefined;
  readonly isError: boolean;
  readonly isPlaceholderData: boolean;
  readonly refetch: () => unknown;
}): ReadState<Value> {
  if (query.data !== undefined)
    return { kind: 'ready', value: query.data, refreshing: query.isPlaceholderData };
  return query.isError
    ? { kind: 'failed', retry: () => void query.refetch() }
    : { kind: 'pending' };
}

export function mapRead<From, To>(
  state: ReadState<From>,
  change: (value: From) => To
): ReadState<To> {
  return state.kind === 'ready' ? { ...state, value: change(state.value) } : state;
}

/** 하나라도 실패하면 실패, 하나라도 받는 중이면 받는 중이다. 다시 시도는 실패한 쪽만 부른다. */
export function joinReads<Left, Right>(
  left: ReadState<Left>,
  right: ReadState<Right>
): ReadState<readonly [Left, Right]> {
  if (left.kind === 'failed') return left;
  if (right.kind === 'failed') return right;
  if (left.kind === 'pending' || right.kind === 'pending') return { kind: 'pending' };
  return {
    kind: 'ready',
    value: [left.value, right.value],
    refreshing: left.refreshing || right.refreshing
  };
}
