/**
 * @module 책임: 긴 표의 `N곳 더 보기`·`접기` 단추와 그 열림을 쥔다. 표의 줄은 서버가 다 그려 넘기고, 처음 몇 줄 뒤의 줄은 열림 표지
 * (`data-open`)를 보고 CSS로만 숨긴다 — 표가 client로 넘어오지 않고 서버를 다시 읽지 않는다(09 §9.1 규칙 9).
 */
'use client';

import { type ReactNode, useState } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';

export function MoreRows({
  rest,
  unit,
  noun,
  children
}: {
  /** 접힌 줄 수다. 0이면 단추를 두지 않는다. */
  readonly rest: number;
  readonly unit: string;
  /** 단추 글의 이름 `학교`·`업체`다. */
  readonly noun: string;
  readonly children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div data-open={open} className='group/more grid min-w-0 grid-cols-1'>
      {children}
      {rest > 0 ? (
        <div className='px-3 pt-1'>
          <Button variant='chip' aria-expanded={open} onClick={() => setOpen((value) => !value)}>
            {open ? '접기' : `${noun} ${formatCount(rest, unit)} 더 보기`}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
