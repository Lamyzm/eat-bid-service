/** @module 책임: 사업장마다 값 받은 공고·받은 순서·예상 낙찰과 첫 번째였을 때와의 차이·실제 낙찰을 한 줄로 그린다. */
import type { OperatorValueOrderBusiness } from '@/api/operator';
import { formatCount } from '@/shared/lib/number-format';
import { Table, TableBody, TableHeader, TableRow } from '@/shared/ui/table';

import {
  areaListText,
  businessName,
  customerName,
  winsPerThousandText
} from '../utils/present-value-orders';
import {
  ChangeText,
  HeadCell,
  ROW_CLASS,
  RowButton,
  SubLine,
  ValueCell,
  WonBadge
} from './board-cells';
import { OrderBar } from './order-marks';

/** 좁은 창에서는 이름·건수·순서·차이만 남긴다. */
const WIDE_ONLY = 'max-lg:hidden';

interface BusinessTableProps {
  readonly businesses: readonly OperatorValueOrderBusiness[];
  readonly onBusiness: (registeredBusinessId: string) => void;
}

export function BusinessTable({ businesses, onBusiness }: BusinessTableProps) {
  return (
    <Table aria-label='사업장마다 받은 값'>
      <TableHeader>
        <TableRow className='border-line'>
          <HeadCell>사업장</HeadCell>
          <HeadCell className={WIDE_ONLY}>지역</HeadCell>
          <HeadCell end>값 받은 공고</HeadCell>
          <HeadCell className='lg:w-1/4'>받은 순서</HeadCell>
          <HeadCell end className={WIDE_ONLY}>
            1,000건당 예상 낙찰
          </HeadCell>
          <HeadCell end className={WIDE_ONLY}>
            늘 첫 번째였다면
          </HeadCell>
          <HeadCell end>차이</HeadCell>
          <HeadCell end className={WIDE_ONLY}>
            실제 낙찰
          </HeadCell>
        </TableRow>
      </TableHeader>
      <TableBody>
        {businesses.map((business) => (
          <TableRow key={business.registeredBusinessId} className={ROW_CLASS}>
            <ValueCell>
              <RowButton onClick={() => onBusiness(business.registeredBusinessId)}>
                {businessName(business)}
              </RowButton>
              <SubLine>{customerName(business.customer)}</SubLine>
            </ValueCell>
            <ValueCell className={WIDE_ONLY}>
              {areaListText(business.mainArea, business.otherAreaCount)}
            </ValueCell>
            <ValueCell end>{formatCount(business.noticeCount)}</ValueCell>
            <ValueCell>
              <OrderBar counts={business.orders} />
            </ValueCell>
            <ValueCell end className={`${WIDE_ONLY} font-bold`}>
              {winsPerThousandText(business.expectation.winRatio)}
            </ValueCell>
            <ValueCell end className={WIDE_ONLY}>
              {winsPerThousandText(business.expectation.firstWinRatio)}
            </ValueCell>
            <ValueCell end>
              <ChangeText percent={business.expectation.changePercent} />
            </ValueCell>
            <ValueCell end className={WIDE_ONLY}>
              {business.wonCount === 0 ? (
                '0건'
              ) : (
                <WonBadge>{formatCount(business.wonCount)}</WonBadge>
              )}
            </ValueCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
