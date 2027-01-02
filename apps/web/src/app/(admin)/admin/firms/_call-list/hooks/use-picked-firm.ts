/** @module 책임: 위 칸에 펼친 업체를 주소에 두고, 목록이 바뀌어도 사람이 고르기 전에는 다른 업체로 바꾸지 않는다(#1689). */
'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useQueryState } from 'nuqs';
import { useEffect, useRef, useState } from 'react';

import { operatorCallQueryKeys } from '@/api/operator-calls';
import type { CallFirm } from '@/app/(admin)/admin/firms/_call-firm/utils/present-call-firm';
import { parseAsFirmId } from '@/app/(admin)/admin/firms/_utils/call-list-search';
import { notifyFailure } from '@/shared/ui/notify';

import { pickedFirm, type PickedFirm, type PlacedFirm } from '../utils/picked-firm';

export function usePickedFirm(
  firms: readonly CallFirm[],
  /** 목록을 읽은 때다. */
  readAt: number,
  leaving: ReadonlySet<string>
): { readonly picked: PickedFirm; readonly pick: (id: string) => void } {
  const client = useQueryClient();
  const [wantedId, setWantedId] = useQueryState(
    'firm',
    parseAsFirmId.withOptions({ history: 'replace', scroll: false })
  );
  const [wanted, setWanted] = useState({ id: wantedId, readAt });
  if (wanted.id !== wantedId) setWanted({ id: wantedId, readAt });
  const [last, setLast] = useState<PlacedFirm | null>(null);
  const picked = pickedFirm(firms, {
    wantedId,
    reread: wanted.id === wantedId && wanted.readAt !== readAt,
    last,
    leaving
  });
  // 그리는 중에 적어 둔다. effect로 미루면 그사이 온 목록에서 어느 업체가 펼쳐 있었는지 잃는다.
  if (picked.kind === 'shown' && (picked.firm !== last?.firm || picked.at !== last.at)) {
    setLast({ firm: picked.firm, at: picked.at });
  }
  const awaiting = picked.kind === 'awaiting';
  const awaited = useRef<string | null>(null);
  useEffect(() => {
    if (!awaiting) return;
    awaited.current = wantedId;
    void client.refetchQueries(
      { queryKey: operatorCallQueryKeys.list() },
      { cancelRefetch: false }
    );
  }, [awaiting, wantedId, client]);
  const shownId = picked.kind === 'shown' ? picked.firm.id : null;
  // 새로 읽은 목록에도 주소의 업체가 없어 다른 업체를 폈으면 주소도 그 업체로 고친다. 그대로 두면 누가 그 업체를 다시 담을 때 번호가 말없이 바뀐다.
  useEffect(() => {
    if (wantedId === null || shownId === null || wantedId === shownId) return;
    // 열려던 업체 대신 다른 업체가 펼쳐졌다. 말하지 않으면 그 번호로 전화한다.
    if (awaited.current === wantedId) notifyFailure('전화할 곳에서 빠진 업체예요');
    void setWantedId(shownId);
  }, [wantedId, shownId, setWantedId]);
  return { picked, pick: (id) => void setWantedId(id) };
}
