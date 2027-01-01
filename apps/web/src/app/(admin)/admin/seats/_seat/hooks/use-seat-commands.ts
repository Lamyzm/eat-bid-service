/**
 * @module 책임: 자리 하나에 고객을 넣고 빼는 명령을 보내고, 끝나면 자리 목록과 고객 화면·고객 목록의 맡은 지역을 다시 읽게 한다(#1600).
 *
 * 서버는 자리를 저장한 뒤 답을 만들다 실패할 수 있다(ADR 0152). 그래서 답을 받지 못하면 다시 읽은 자리로 판정한다. 바란 대로 되어 있으면 성공이고,
 * 아닐 때만 실패다.
 */
'use client';

import { useQueryClient } from '@tanstack/react-query';

import {
  addOperatorAccountSeat,
  operatorQueries,
  operatorQueryKeys,
  removeOperatorAccountSeat,
  type OperatorSeatAccount,
  type OperatorSeatPlace
} from '@/api/operator';
import { useSingleMutation } from '@/shared/lib/use-single-mutation';

import { hasAccountSeat, hasCustomer, type OccupiedSeats } from '../utils/present-seat';

export function useSeatCommands() {
  const client = useQueryClient();
  const reread = () =>
    Promise.all([
      client.invalidateQueries({ queryKey: operatorQueryKeys.seats() }),
      client.invalidateQueries({ queryKey: operatorQueryKeys.customers() })
    ]);
  const settle = async (send: () => Promise<unknown>, done: (seats: OccupiedSeats) => boolean) => {
    try {
      await send();
    } catch (error) {
      await reread();
      const read = client.getQueryData(operatorQueries.seatBoard().queryKey);
      if (read?.kind !== 'seats' || !done(read.response.occupied)) throw error;
      return;
    }
    // 다시 읽기가 끝날 때까지 보내는 중으로 둔다. 먼저 풀면 옛 목록의 `넣기`가 잠깐 다시 눌린다.
    await reread();
  };
  const add = useSingleMutation({
    mutationFn: (input: OperatorSeatPlace & { readonly workspaceId: string }) =>
      settle(
        () => addOperatorAccountSeat(input),
        (seats) => hasCustomer(seats, input)
      )
  });
  const remove = useSingleMutation({
    mutationFn: (account: OperatorSeatAccount) =>
      settle(
        () => removeOperatorAccountSeat(account),
        (seats) => !hasAccountSeat(seats, account.accountSeatId)
      )
  });
  return { add, remove };
}

export type SeatCommands = ReturnType<typeof useSeatCommands>;
