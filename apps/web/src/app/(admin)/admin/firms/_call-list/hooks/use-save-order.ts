/**
 * @module 책임: 지금 목록을 새로 읽고 그 위에서 차례를 고쳐 저장한다. 그사이 다른 담당자가 담거나 뺀 업체를 되살리거나 빠뜨리지 않는다(#1689).
 */
'use client';

import { useQueryClient } from '@tanstack/react-query';

import {
  operatorCallQueries,
  readOperatorCallList,
  setOperatorCallListOrder,
  type OperatorCallListRead
} from '@/api/operator-calls';

/** 지금 목록의 업체들을 받아 저장할 차례로 세운다. */
export type Arrange = (current: readonly string[]) => readonly string[];

/** 읽고 보내는 사이에 목록이 또 바뀌면 한 번만 다시 한다. */
const TRIES = 2;

/** 저장하지 못했으면 false다. 읽거나 보내다 실패하면 던진다. */
export function useSaveOrder(): (arrange: Arrange) => Promise<boolean> {
  const client = useQueryClient();
  return async (arrange) => {
    for (let tried = 0; tried < TRIES; tried += 1) {
      const read = await readOperatorCallList();
      if (read.kind !== 'list') return false;
      const { response } = read;
      const ids = arrange(response.firms.map((firm) => firm.supplierPartyId));
      const { kind } = await setOperatorCallListOrder(ids);
      if (kind !== 'saved') continue;
      const firms = response.firms.toSorted(
        (left, right) => ids.indexOf(left.supplierPartyId) - ids.indexOf(right.supplierPartyId)
      );
      // 다시 읽기를 기다리는 동안 옛 차례가 잠깐 보이지 않게 저장한 차례를 먼저 넣는다.
      const ordered: OperatorCallListRead = { kind: 'list', response: { ...response, firms } };
      client.setQueryData(operatorCallQueries.list().queryKey, ordered);
      return true;
    }
    return false;
  };
}
