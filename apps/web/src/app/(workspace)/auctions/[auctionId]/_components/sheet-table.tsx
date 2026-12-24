/**
 * @module 책임: 공고 상세의 자료 판에 서는 표다. 판을 내려도 머리 줄은 위에 남는다. 표의 가로 스크롤 상자를 풀어 머리가 판의 스크롤에 붙으므로, 좁은 폭에서 숨길 열은
 * 부르는 쪽이 정한다.
 */
import type { ReactNode } from 'react';

import { Table } from '@/shared/ui/table';

export function SheetTable({
  label,
  children
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <div className='[&_[data-slot=table-container]]:overflow-visible [&_thead]:sticky [&_thead]:top-0 [&_thead]:z-2 [&_thead]:bg-panel'>
      <Table density='kit' aria-label={label} className='text-label'>
        {children}
      </Table>
    </div>
  );
}
