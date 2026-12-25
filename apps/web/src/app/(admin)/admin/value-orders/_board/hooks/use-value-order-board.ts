/** @module 책임: 고른 달과 지역의 배정 집계를 읽어 화면이 고를 상태 하나로 돌려준다. 첫 값은 서버가 읽은 답이다. */
'use client';

import { useQuery } from '@tanstack/react-query';

import {
  operatorQueries,
  type OperatorValueOrderBoardInput,
  type OperatorValueOrderBoardRead,
  type OperatorValueOrderBoardV1Response
} from '@/api/operator';

export type ValueOrderBoardState =
  | { readonly kind: 'forbidden' }
  | {
      readonly kind: 'board';
      readonly response: OperatorValueOrderBoardV1Response;
      readonly refreshing: boolean;
      /** 고른 조건을 읽지 못했다. 이때 `response`는 처음 읽은 답이라 달 고르기에만 쓰고 표로 보이지 않는다. */
      readonly failed: boolean;
      readonly retry: () => void;
    };

export function useValueOrderBoard(input: {
  readonly board: OperatorValueOrderBoardInput;
  readonly initialBoard: OperatorValueOrderBoardInput;
  readonly initial: OperatorValueOrderBoardRead;
}): ValueOrderBoardState {
  const { board, initialBoard, initial } = input;
  const isInitial = board.month === initialBoard.month && board.areaId === initialBoard.areaId;
  const query = useQuery({
    ...operatorQueries.valueOrderBoard(board),
    ...(isInitial ? { initialData: initial } : {})
  });
  const read = query.data ?? initial;
  if (read.kind === 'forbidden') return read;
  return {
    kind: 'board',
    response: read.response,
    refreshing: query.isPlaceholderData,
    // 창으로 돌아와 다시 읽다 실패한 것은 실패로 치지 않는다. 읽은 답이 남아 있어 보이던 표를 그대로 둔다.
    failed: query.isLoadingError,
    retry: () => void query.refetch()
  };
}
