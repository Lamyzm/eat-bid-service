/**
 * @module 책임: 전화할 차례를 바꾸는 동안의 초안을 들고, 저장할 때 목록 전체를 새 차례로 보낸다. 그사이 누가 담거나 빼서 저장되지 않았으면 새 목록을 보이고
 * 알린다(#1689).
 */
'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { operatorCallQueries, setOperatorCallListOrder } from '@/api/operator-calls';
import { useSingleMutation } from '@/shared/lib/use-single-mutation';
import { notifyFailure } from '@/shared/ui/notify';

import type { CallFirm } from '../utils/present-call-list';
import { inOrder, moved, type Direction } from '../utils/reorder';

const TOAST = 'operator-call-order';

export function useCallOrder(firms: readonly CallFirm[]) {
  const client = useQueryClient();
  const { queryKey } = operatorCallQueries.list();
  /** 옮기는 중인 차례다. 옮기지 않으면 null이다. */
  const [draft, setDraft] = useState<readonly string[] | null>(null);
  const ordered = draft === null ? firms : inOrder(firms, draft);
  const command = useSingleMutation({
    mutationFn: setOperatorCallListOrder,
    onSuccess: async (outcome, ids) => {
      if (outcome.kind === 'saved') {
        // 다시 읽기를 기다리는 동안 옛 차례가 잠깐 보이지 않게 저장한 차례를 먼저 넣는다.
        const place = new Map(ids.map((id, index) => [id, index]));
        client.setQueryData(queryKey, (read) =>
          read?.kind !== 'list'
            ? read
            : {
                ...read,
                response: {
                  ...read.response,
                  firms: read.response.firms.toSorted(
                    (left, right) =>
                      (place.get(left.supplierPartyId) ?? ids.length) -
                      (place.get(right.supplierPartyId) ?? ids.length)
                  )
                }
              }
        );
      } else {
        notifyFailure('그사이 목록이 바뀌어 순서를 저장하지 못했어요', {
          id: TOAST,
          description: '새 목록을 확인한 뒤 순서를 다시 바꿔 주세요.'
        });
      }
      setDraft(null);
      await client.invalidateQueries({ queryKey });
    },
    onError: () =>
      notifyFailure('순서를 저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.', { id: TOAST })
  });
  return {
    firms: ordered,
    ordering: draft !== null,
    saving: command.isPending && draft !== null,
    start: () => setDraft(firms.map(({ id }) => id)),
    canMove: (id: string, direction: Direction) => moved(ordered, id, direction) !== null,
    /** 옮긴 뒤 그 업체가 몇 번째인지 돌려준다. 옮기지 못하면 null이다. */
    move: (id: string, direction: Direction): number | null => {
      const next = moved(ordered, id, direction);
      if (next === null) return null;
      setDraft(next.map((firm) => firm.id));
      return next.findIndex((firm) => firm.id === id) + 1;
    },
    save: () => {
      const unchanged = ordered.every((firm, index) => firm.id === firms[index]?.id);
      if (unchanged) setDraft(null);
      else command.mutate(ordered.map(({ id }) => id));
    }
  };
}
