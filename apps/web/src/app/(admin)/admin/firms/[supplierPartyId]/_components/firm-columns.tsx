/**
 * @module 책임: 업체 한 곳 화면의 칸 나눔을 정한다. 뼈대와 다 읽은 화면이 같은 자리에 같은 크기로 서게 한다(#1689).
 */
import type { ReactNode } from 'react';

interface FirmColumnsProps {
  /** 색 칸 둘이다. */
  readonly tiles: ReactNode;
  readonly operations: ReactNode;
  readonly ledger: ReactNode;
}

/** 좁으면 색 칸, 연락 판, 투찰 공고 표의 차례로 쌓는다. 이 화면의 일은 연락이라 표가 맨 뒤다. 넓으면 표가 왼쪽에 선다. */
export function FirmColumns({ tiles, operations, ledger }: FirmColumnsProps) {
  return (
    <div className='@container/firm'>
      <div className='grid items-start gap-3 @5xl/firm:grid-cols-[minmax(0,1fr)_minmax(0,1.41fr)]'>
        <div className='grid min-w-0 gap-3 @5xl/firm:col-start-2 @5xl/firm:row-start-1'>
          <div className='grid grid-cols-[minmax(0,1.24fr)_minmax(0,1fr)] gap-3 min-h-52 sm:min-h-60'>
            {tiles}
          </div>
          {operations}
        </div>
        <div className='min-w-0 @5xl/firm:col-start-1 @5xl/firm:row-start-1'>{ledger}</div>
      </div>
    </div>
  );
}
