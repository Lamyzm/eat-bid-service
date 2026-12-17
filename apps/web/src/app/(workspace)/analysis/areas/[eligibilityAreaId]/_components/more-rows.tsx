/**
 * @module 책임: 긴 표의 `N곳 더 보기`·`접기` 단추와 그 열림을 쥔다. 표는 처음 몇 줄만 보이고 나머지는 같은 자리에서 펼친다 — 다 받은 줄을
 * 자르기만 하므로 서버를 다시 읽지 않는다(09 §9.1 규칙 9).
 */
'use client';

import { type ReactNode, useState } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';

export function MoreRows<T>({
  rows,
  first,
  unit,
  noun,
  children
}: {
  readonly rows: readonly T[];
  readonly first: number;
  readonly unit: string;
  /** 단추 글의 이름 `학교`·`업체`다. */
  readonly noun: string;
  readonly children: (shown: readonly T[]) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const rest = rows.length - first;
  return (
    <>
      {children(open ? rows : rows.slice(0, first))}
      {rest > 0 ? (
        <div className='px-3 pt-1'>
          <Button variant='chip' aria-expanded={open} onClick={() => setOpen((value) => !value)}>
            {open ? '접기' : `${noun} ${formatCount(rest, unit)} 더 보기`}
          </Button>
        </div>
      ) : null}
    </>
  );
}
