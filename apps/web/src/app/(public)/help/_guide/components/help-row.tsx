/**
 * @module 책임: 첫 화면 목록의 칸 하나 — 이름, 그 아래 한 줄로 자른 덧글, 화살표 — 를 그린다. 묶음 목록·묶음 안 글·찾은 글이 같은 꼴이다.
 */
import type { ReactNode } from 'react';

import { Icons } from '@/shared/ui/icons';

export function HelpRow({ name, note }: { readonly name: ReactNode; readonly note: ReactNode }) {
  return (
    <>
      <b>{name}</b>
      {note === null ? null : <span data-slot='help-row-note'>{note}</span>}
      <Icons.chevronRight aria-hidden='true' />
    </>
  );
}
