/** @module 책임: 펼친 공고 하나의 값 축과, 사업장마다 받은 순서·값·금액·예상 낙찰·실제 결과 표를 그린다. */
import type { Temporal } from '@eatbid/domain';

import type { OperatorValueOrderAssignment, OperatorValueOrderNotice } from '@/api/operator';
import { momentText } from '@/app/(admin)/admin/_utils/operator-text';
import { formatBidValuePercent, formatCount } from '@/shared/lib/number-format';
import { Table, TableBody, TableHeader, TableRow } from '@/shared/ui/table';

import {
  areaName,
  assignmentResult,
  businessName,
  orderName,
  winsPerThousandText,
  wonText
} from '../utils/present-value-orders';
import { ChangeText, HeadCell, NameCell, ResultText, SubLine, ValueCell } from './board-cells';
import { OrderDot } from './order-marks';
import { ValueAxis } from './value-axis';

function AssignmentRow({
  assignment,
  today
}: {
  readonly assignment: OperatorValueOrderAssignment;
  readonly today: Temporal.PlainDate;
}) {
  const { bid } = assignment;
  return (
    <TableRow className='h-11.5 border-line hover:bg-transparent'>
      <ValueCell>
        <span className='inline-flex items-center gap-1.5'>
          <OrderDot sequence={assignment.sequence} />
          {orderName(assignment.sequence)}
        </span>
      </ValueCell>
      <NameCell>
        <strong className='font-bold'>{businessName(assignment)}</strong>
        {assignment.mainArea === null ? null : <SubLine>{areaName(assignment.mainArea)}</SubLine>}
      </NameCell>
      <ValueCell className='tabular-nums'>
        {momentText(assignment.firstAssignedAt, today)}
      </ValueCell>
      <ValueCell end className='font-bold'>
        {formatBidValuePercent(assignment.value.rate.value)}
      </ValueCell>
      <ValueCell end>
        {wonText(assignment.value.amount.amount)}
        {assignment.earlierAmounts.map((amount) => (
          <SubLine key={amount.amount}>기초금액 정정 전 {wonText(amount.amount)}</SubLine>
        ))}
      </ValueCell>
      <ValueCell end>
        {winsPerThousandText(assignment.expectedWinRatio)}
        {assignment.expectedRoundCount === null || assignment.expectedWinRatio === null ? null : (
          <SubLine>공고 {formatCount(assignment.expectedRoundCount)} 기준</SubLine>
        )}
      </ValueCell>
      <ValueCell end>{winsPerThousandText(assignment.firstExpectedWinRatio)}</ValueCell>
      <ValueCell end>
        <ChangeText percent={assignment.changePercent} />
      </ValueCell>
      <ValueCell>
        <ResultText result={assignmentResult(assignment.result)} />
        {bid === null || bid.sameAsAssigned ? null : (
          <SubLine>
            넣은 금액 {wonText(bid.amount.amount)} ({formatBidValuePercent(bid.rate.value)})
          </SubLine>
        )}
      </ValueCell>
    </TableRow>
  );
}

export function NoticeDetail({
  notice,
  today
}: {
  readonly notice: OperatorValueOrderNotice;
  readonly today: Temporal.PlainDate;
}) {
  return (
    <div className='grid gap-3 px-4 py-5 max-lg:min-w-220'>
      <ValueAxis notice={notice} />
      <div className='rounded-panel bg-panel'>
        <Table aria-label='사업장마다 받은 값과 결과'>
          <TableHeader>
            <TableRow className='border-line hover:bg-transparent'>
              <HeadCell>순서</HeadCell>
              <HeadCell>사업장</HeadCell>
              <HeadCell>처음 연 시각</HeadCell>
              <HeadCell end>받은 값</HeadCell>
              <HeadCell end>금액</HeadCell>
              <HeadCell end>1,000건당 예상 낙찰</HeadCell>
              <HeadCell end>첫 번째였다면</HeadCell>
              <HeadCell end>차이</HeadCell>
              <HeadCell>결과</HeadCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {notice.assignments.map((assignment) => (
              <AssignmentRow
                key={assignment.registeredBusinessId}
                assignment={assignment}
                today={today}
              />
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
