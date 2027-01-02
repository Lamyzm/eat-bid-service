/** @module 책임: 다른 칸을 여는 단추다. 조립(`page.tsx`)이 칸 이름을 넣어 만들므로 칸끼리 서로를 모른다. */
'use client';

import type { ReactNode } from 'react';

import { Button } from '@/shared/ui/button';
import { useBoard } from '@/shared/ui/expand-board/expand-board';

export function OpenTileButton({
  tileId,
  children
}: {
  readonly tileId: string;
  readonly children: ReactNode;
}) {
  const { open } = useBoard();
  return (
    <Button
      className='h-9 rounded-control px-4 text-label max-lg:h-11'
      onClick={() => open(tileId)}
    >
      {children}
    </Button>
  );
}
