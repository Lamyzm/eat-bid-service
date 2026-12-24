/** @module 책임: 결과 칸이 고를 읽기 상태의 꼴을 정한다. 화면은 이것을 `switch`로만 고르고 조회의 boolean을 다시 조합하지 않는다. */
export type ReadState<Value> =
  | { readonly kind: 'pending' }
  | {
      readonly kind: 'ready';
      readonly value: Value;
      /** 같은 기간과 사업장에서 거름·찾기·고른 업체만 바꾸는 동안 앞 목록을 보이는 중이다. */
      readonly refreshing: boolean;
    }
  | { readonly kind: 'failed'; readonly retry: () => void };

/** 한 칸이 두 조회를 함께 쓸 때 상태를 하나로 모은다. 하나라도 실패하면 실패이고, 다시 읽기는 실패한 것만 부른다. */
export function bothRead<Left, Right>(
  left: ReadState<Left>,
  right: ReadState<Right>
): ReadState<readonly [Left, Right]> {
  if (left.kind === 'failed' || right.kind === 'failed')
    return {
      kind: 'failed',
      retry() {
        if (left.kind === 'failed') left.retry();
        if (right.kind === 'failed') right.retry();
      }
    };
  if (left.kind === 'pending' || right.kind === 'pending') return { kind: 'pending' };
  return {
    kind: 'ready',
    value: [left.value, right.value],
    refreshing: left.refreshing || right.refreshing
  };
}
