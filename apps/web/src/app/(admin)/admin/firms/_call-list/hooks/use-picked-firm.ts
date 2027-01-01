/** @module 책임: 위 칸에 펼친 업체를 주소와 함께 들고, 목록이 바뀌어도 사람이 고르기 전에는 다른 업체로 바꾸지 않는다(#1689). */
'use client';

import { useQueryState } from 'nuqs';
import { useState } from 'react';

import { parseAsFirmId } from '@/app/(admin)/admin/firms/_utils/call-list-search';

import { pickedFirm, type PickedFirm, type PlacedFirm } from '../utils/picked-firm';
import type { CallFirm } from '../utils/present-call-list';

export function usePickedFirm(
  firms: readonly CallFirm[],
  leaving: ReadonlySet<string>
): { readonly picked: PickedFirm; readonly pick: (id: string) => void } {
  const [wantedId, setWantedId] = useQueryState(
    'firm',
    parseAsFirmId.withOptions({ history: 'replace', scroll: false })
  );
  const [last, setLast] = useState<PlacedFirm | null>(null);
  const picked = pickedFirm(firms, wantedId, last, leaving);
  // 그리는 중에 적어 둔다. effect로 미루면 그사이 온 목록에서 어느 업체가 펼쳐 있었는지 잃는다.
  if (picked.kind === 'shown' && (picked.firm !== last?.firm || picked.at !== last.at)) {
    setLast({ firm: picked.firm, at: picked.at });
  }
  return { picked, pick: (id) => void setWantedId(id) };
}
