/**
 * @module 책임: 전화할 차례를 바꾸는 동안의 초안을 들고, 저장할 때 그사이 담기거나 빠진 업체에 맞춰 보낸다. 저장하지 못하면 옮긴 차례를 그대로 둔다(#1689).
 */
'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { operatorCallQueryKeys } from '@/api/operator-calls';
import type { CallFirm } from '@/app/(admin)/admin/firms/_call-firm/utils/present-call-firm';
import { useSingleMutation } from '@/shared/lib/use-single-mutation';
import { closeNotice, notifyFailure } from '@/shared/ui/notify';

import { moved, onLatest, type Direction } from '../utils/reorder';
import { useSaveOrder } from './use-save-order';

const TOAST = 'operator-call-order';

export function useCallOrder(firms: readonly CallFirm[]) {
  const client = useQueryClient();
  const saveOrder = useSaveOrder();
  /** 옮기는 중인 차례다. 옮기지 않으면 null이다. */
  const [draft, setDraft] = useState<readonly CallFirm[] | null>(null);
  // 옮기는 사이 다른 담당자가 담거나 뺀 업체는 저장할 때 맞춘다. 누르던 줄이 그사이 사라지거나 밀리지 않는다.
  const ordered =
    draft === null ? firms : draft.map((firm) => firms.find(({ id }) => id === firm.id) ?? firm);
  const command = useSingleMutation({
    mutationFn: (ids: readonly string[]) => saveOrder((current) => onLatest(ids, current)),
    onSuccess: async (saved) => {
      if (saved) {
        closeNotice(TOAST);
        setDraft(null);
      } else {
        notifyFailure('그사이 목록이 바뀌어 순서를 저장하지 못했어요', {
          id: TOAST,
          description: '순서 저장을 다시 눌러 주세요.'
        });
      }
      await client.invalidateQueries({ queryKey: operatorCallQueryKeys.list() });
    },
    onError: () =>
      notifyFailure('순서를 저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.', { id: TOAST })
  });
  const saving = command.isPending && draft !== null;
  return {
    firms: ordered,
    ordering: draft !== null,
    saving,
    start: () => setDraft(firms),
    cancel: () => setDraft(null),
    // 저장하는 사이에 옮긴 것은 저장이 끝나며 사라진다.
    canMove: (id: string, direction: Direction) =>
      !saving && moved(ordered, id, direction) !== null,
    /** 옮긴 뒤 그 업체가 몇 번째인지 돌려준다. 옮기지 못하면 null이다. */
    move: (id: string, direction: Direction): number | null => {
      const next = saving ? null : moved(ordered, id, direction);
      if (next === null) return null;
      setDraft(next);
      return next.findIndex((firm) => firm.id === id) + 1;
    },
    save: () => {
      const now = firms.map(({ id }) => id);
      const next = onLatest(
        ordered.map(({ id }) => id),
        now
      );
      if (next.every((id, index) => id === now[index])) setDraft(null);
      else command.mutate(next);
    }
  };
}
