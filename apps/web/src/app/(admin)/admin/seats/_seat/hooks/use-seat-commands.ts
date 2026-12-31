/**
 * @module 책임: 자리 하나에 고객을 넣고 빼는 명령을 보내고, 끝나면 자리 목록과 고객 화면의 `맡은 지역`을 다시 읽게 한다(#1600).
 *
 * 답을 받지 못했어도 다시 읽는다. 서버는 자리를 저장한 뒤 답을 만들다 실패할 수 있어(ADR 0152) 저장됐는지는 다시 읽은 자리만이 말해 준다.
 */
'use client';

import { useQueryClient } from '@tanstack/react-query';

import {
  addOperatorAccountSeat,
  operatorQueryKeys,
  removeOperatorAccountSeat
} from '@/api/operator';
import { useSingleMutation } from '@/shared/lib/use-single-mutation';

export function useSeatCommands() {
  const client = useQueryClient();
  // 다시 읽기가 끝날 때까지 보내는 중으로 둔다. 먼저 풀면 옛 목록의 `넣기`가 잠깐 다시 눌린다.
  const reread = () => client.invalidateQueries({ queryKey: operatorQueryKeys.seats() });
  const add = useSingleMutation({
    mutationFn: addOperatorAccountSeat,
    onSuccess: reread,
    onError: reread
  });
  const remove = useSingleMutation({
    mutationFn: removeOperatorAccountSeat,
    onSuccess: reread,
    onError: reread
  });
  return { add, remove };
}

export type SeatCommands = ReturnType<typeof useSeatCommands>;
