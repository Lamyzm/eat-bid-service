/** @module 책임: 기록의 첫 칸에 업체 이름, 기간, 넣은 공고와 낙찰의 합계, 무엇으로 누가 만들었는지를 그린다(ADR 0163). */
import type {
  FirmRecordHolder,
  FirmRecordPeriod,
  FirmRecordTotals
} from '@eatbid/contracts/api/v1/firm-records';

import { formatExactEokWon, groupDigits } from '@/shared/lib/number-format';
import { BrandMark } from '@/shell/layout/brand-mark';

import { nameWidth, recordName } from '../utils/record-name';
import { recordMonths, recordPeriodName } from '../utils/period-words';
import { cssNumbers, RecordNumber, RecordTile } from './record-tile';

const TITLE_ID = 'record-title';

function Brand({ firm }: { readonly firm: FirmRecordHolder }) {
  return (
    <div data-slot='record-brand'>
      <BrandMark />
      eatbid
      {firm.maskedBusinessNumber === null ? null : (
        <span className='tabular-nums'>사업자번호 {firm.maskedBusinessNumber}</span>
      )}
    </div>
  );
}

export function SummaryTile({
  firm,
  period,
  totals
}: {
  readonly firm: FirmRecordHolder;
  readonly period: FirmRecordPeriod;
  readonly totals: FirmRecordTotals;
}) {
  const name = recordName(firm);
  return (
    <RecordTile name='summary' tone='blue' labelledBy={TITLE_ID}>
      <Brand firm={firm} />
      <h1 id={TITLE_ID} style={cssNumbers({ '--name-width': nameWidth(name) })}>
        {name}
        <small>{recordPeriodName(period)} 투찰 기록</small>
      </h1>
      <dl data-slot='record-sum'>
        <div>
          <dt>넣은 공고</dt>
          <RecordNumber value={groupDigits(totals.bidCount)} unit='건' />
        </div>
        <div>
          <dt>낙찰</dt>
          <RecordNumber value={groupDigits(totals.awardedCount)} unit='건' />
        </div>
        <div>
          <dt>낙찰 금액</dt>
          <RecordNumber
            value={
              totals.awardedAmount === null
                ? '모름'
                : formatExactEokWon(totals.awardedAmount.amount)
            }
          />
        </div>
      </dl>
      <p data-slot='record-source'>
        eaT에 공개된 {recordMonths(period)} 개찰 결과로 eatbid가 만들었어요.
      </p>
    </RecordTile>
  );
}

/** 지난 12달에 결과가 정해진 공고가 없는 업체다. */
export function EmptySummaryTile({ firm }: { readonly firm: FirmRecordHolder }) {
  const name = recordName(firm);
  return (
    <RecordTile name='summary' tone='blue' labelledBy={TITLE_ID}>
      <Brand firm={firm} />
      <h1 id={TITLE_ID} style={cssNumbers({ '--name-width': nameWidth(name) })}>
        {name}
        <small>투찰 기록</small>
      </h1>
      <p data-slot='record-source'>
        지난 1년 동안 eaT에 공개된 개찰 결과에는 이 업체가 넣은 공고가 없어요.
      </p>
    </RecordTile>
  );
}
