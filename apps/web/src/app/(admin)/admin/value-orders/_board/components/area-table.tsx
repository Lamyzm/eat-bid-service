/** @module 책임: 참가제한지역마다 사업장·공고 수, 공고마다 연 사업장, 나간 순서와 첫 번째 대비 평균, 여러 고객이 연 공고 수를 한 줄로 그린다. */
import type { OperatorValueOrderArea } from '@/api/operator';
import { formatCount } from '@/shared/lib/number-format';
import { Table, TableBody, TableHeader, TableRow } from '@/shared/ui/table';

import { areaName, averageOpenedText } from '../utils/present-value-orders';
import {
  AverageChange,
  HeadCell,
  NameCell,
  ROW_CLASS,
  RowButton,
  ValueCell,
  WIDE_ONLY
} from './board-cells';
import { OrderBar } from './order-marks';

interface AreaTableProps {
  readonly areas: readonly OperatorValueOrderArea[];
  readonly onArea: (codeValueId: string) => void;
}

/** 지역을 모르는 공고는 고를 지역이 없어 누르지 못한다. */
function AreaName({
  row,
  onArea
}: { readonly row: OperatorValueOrderArea } & Pick<AreaTableProps, 'onArea'>) {
  const { area } = row;
  if (area === null) return <span className='text-ink-2'>{areaName(area)}</span>;
  return <RowButton onClick={() => onArea(area.codeValueId)}>{areaName(area)}</RowButton>;
}

export function AreaTable({ areas, onArea }: AreaTableProps) {
  return (
    <Table aria-label='지역마다 나간 값'>
      <TableHeader>
        <TableRow className='border-line'>
          <HeadCell>지역</HeadCell>
          <HeadCell end className={WIDE_ONLY}>
            사업장
          </HeadCell>
          <HeadCell end>값이 나간 공고</HeadCell>
          <HeadCell end className={WIDE_ONLY}>
            공고마다 연 사업장
          </HeadCell>
          <HeadCell end className={WIDE_ONLY}>
            가장 많이 연 공고
          </HeadCell>
          <HeadCell className='lg:w-1/4'>나간 순서</HeadCell>
          <HeadCell end>첫 번째 대비 평균</HeadCell>
          <HeadCell end className={WIDE_ONLY}>
            여러 고객이 연 공고
          </HeadCell>
        </TableRow>
      </TableHeader>
      <TableBody>
        {areas.map((row) => (
          <TableRow
            key={row.area?.codeValueId ?? 'unknown'}
            className={row.area === null ? 'h-14.5 border-line' : ROW_CLASS}
          >
            <NameCell>
              <AreaName row={row} onArea={onArea} />
            </NameCell>
            <ValueCell end className={WIDE_ONLY}>
              {formatCount(row.businessCount, '곳')}
            </ValueCell>
            <ValueCell end>{formatCount(row.noticeCount)}</ValueCell>
            <ValueCell end className={`${WIDE_ONLY} font-bold`}>
              {averageOpenedText(row)}
            </ValueCell>
            <ValueCell end className={WIDE_ONLY}>
              {formatCount(row.maxBusinessesPerNotice, '곳')}
            </ValueCell>
            <ValueCell>
              <OrderBar counts={row.orders} />
            </ValueCell>
            <ValueCell end>
              <AverageChange expectation={row.expectation} />
            </ValueCell>
            <ValueCell end className={WIDE_ONLY}>
              {formatCount(row.multipleCustomerAuctionCount)}
            </ValueCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
