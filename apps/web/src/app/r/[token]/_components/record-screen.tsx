/** @module 책임: 투찰 기록의 칸을 시안의 차례대로 놓고, 내용이 없는 칸은 놓지 않는다(ADR 0163). */
import type { FirmRecordV1Response } from '@eatbid/contracts/api/v1/firm-records';

import { AverageTile } from '../_record/components/average-tile';
import { ComparisonTile } from '../_record/components/comparison-tile';
import { ContactTile } from '../_record/components/contact-tile';
import { NextRankTile } from '../_record/components/next-rank-tile';
import { NoticesTile } from '../_record/components/notices-tile';
import { EmptySummaryTile, SummaryTile } from '../_record/components/summary-tile';
import { RecordFrame } from './record-frame';

export function RecordScreen({ response }: { readonly response: FirmRecordV1Response }) {
  const { firm, contactPhoneNumber, record } = response;
  return (
    <RecordFrame>
      {record.status === 'no-notice' ? (
        <EmptySummaryTile firm={firm} />
      ) : (
        <>
          <SummaryTile firm={firm} period={record.period} totals={record.totals} />
          {record.nextRanks.length === 0 ? null : (
            <NextRankTile count={record.totals.nextRankCount} notices={record.nextRanks} />
          )}
          <AverageTile totals={record.totals} months={record.months} />
          <NoticesTile totals={record.totals} months={record.months} />
          <ComparisonTile totals={record.totals} comparison={record.comparison} />
        </>
      )}
      {contactPhoneNumber === null ? null : <ContactTile phoneNumber={contactPhoneNumber} />}
    </RecordFrame>
  );
}
