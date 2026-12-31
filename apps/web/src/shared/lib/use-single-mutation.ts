/**
 * @module 책임: 저장 명령을 한 번에 하나만 보낸다. 앞 명령이 끝나기 전에 온 누름은 버려, 더블클릭이 같은 저장을 두 번 하지 않게 한다(#1445).
 */
'use client';

import { useMutation, type UseMutationOptions } from '@tanstack/react-query';
import { useRef } from 'react';

/**
 * `useMutation`처럼 쓴다. 버린 호출의 콜백은 부르지 않는다. `mutate`와 `reset`은 그릴 때마다 새 함수라 effect의 의존으로 쓰지 않는다.
 * `mutateAsync`는 이 잠금을 지나지 않으므로 돌려주지 않는다.
 */
export function useSingleMutation<Data, Variables = void>(
  options: UseMutationOptions<Data, Error, Variables>
) {
  // `isPending`은 화면을 다시 그린 뒤에야 단추를 막는다. 더블클릭의 둘째 누름은 그보다 먼저 온다.
  const sending = useRef(false);
  const { mutateAsync: _unguarded, ...mutation } = useMutation({
    ...options,
    // 답을 받은 때가 아니라 `onSuccess`가 돌려준 일까지 끝난 뒤에 푼다. 그 뒤에도 옛 값을 든 단추가 남는 화면은 부르는 쪽이 이어서 막는다
    // (고객 화면은 `useCustomerRefresh`의 `refreshing`).
    onSettled: (...settled) => {
      sending.current = false;
      return options.onSettled?.(...settled);
    }
  });
  const mutate: typeof mutation.mutate = (...input) => {
    if (sending.current) return;
    sending.current = true;
    mutation.mutate(...input);
  };
  // 보내는 중에 지우면 단추는 풀리는데 잠금은 남아, 다음 저장이 아무 표시 없이 버려진다.
  const reset = () => {
    if (!sending.current) mutation.reset();
  };
  return { ...mutation, mutate, reset };
}
