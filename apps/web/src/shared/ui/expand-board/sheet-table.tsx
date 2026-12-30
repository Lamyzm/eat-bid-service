/**
 * @module 책임: 자료 판 안의 표다. 판을 내려도 머리 줄이 위에 남는다. 표가 스스로 만드는 가로 스크롤 상자를 풀어야 머리가 판의 스크롤에 붙으므로, 옆으로
 * 넘치지 않게 열을 줄이는 일은 부르는 쪽이 한다.
 */
import type { ComponentProps } from 'react';

import { Table } from '@/shared/ui/table';

export function SheetTable(props: Omit<ComponentProps<typeof Table>, 'density'>) {
  return (
    <div className='[&_[data-slot=table-container]]:overflow-visible [&_thead]:sticky [&_thead]:top-0 [&_thead]:z-1 [&_thead]:bg-panel'>
      <Table density='kit' {...props} />
    </div>
  );
}
