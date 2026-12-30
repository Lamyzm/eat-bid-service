/**
 * @module 책임: 저장 명령을 한 번에 하나만 보낸다. 앞 명령이 끝나기 전에 온 누름은 버려, 더블클릭이 같은 저장을 두 번 하지 않게 한다(#1445).
 */
'use client';

import { useMutation, type UseMutationOptions } from '@tanstack/react-query';
import { useRef } from 'react';

/** `useMutation`과 같게 쓴다. `mutateAsync`는 이 잠금을 지나지 않으므로 돌려주지 않는다. */
export function useSingleMutation<Data, Variables = void>(
  options: UseMutationOptions<Data, Error, Variables>
) {
  // `isPending`은 화면을 다시 그린 뒤에야 단추를 막는다. 더블클릭의 둘째 누름은 그보다 먼저 온다.
  const sending = useRef(false);
  const { mutateAsync: _unguarded, ...mutation } = useMutation({
    ...options,
    // `onSuccess`가 화면을 다시 읽기까지 마친 뒤에 푼다. 답을 받자마자 풀면 옛 값을 든 단추가 한 번 더 보낸다.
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
  return { ...mutation, mutate };
}
