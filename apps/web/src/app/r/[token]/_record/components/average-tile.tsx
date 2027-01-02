/** @module 책임: 같은 공고에 넣은 업체의 평균 낙찰 수와 이 업체의 낙찰 수를 합계와 달별 그림으로 견준다(ADR 0163). */
import type { FirmRecordMonth, FirmRecordTotals } from '@eatbid/contracts/api/v1/firm-records';

import { groupDigits } from '@/shared/lib/number-format';
import { monthNumber } from '@/shared/lib/kst-text';

import { cssNumbers, RecordBlocks, RecordPair, RecordTile } from './record-tile';
import './month-pictures.css';

const TITLE_ID = 'record-average';

export function AverageTile({
  totals,
  months
}: {
  readonly totals: FirmRecordTotals;
  readonly months: readonly FirmRecordMonth[];
}) {
  return (
    <RecordTile name='average' tone='sky' labelledBy={TITLE_ID}>
      <div data-slot='record-lead'>
        <h2 id={TITLE_ID}>같은 공고에 넣은 업체 평균과 비교</h2>
        <RecordPair
          items={[
            { name: 'awarded', label: '실제 낙찰', value: groupDigits(totals.awardedCount) },
            {
              name: 'average',
              label: '참여 업체 평균',
              value: groupDigits(totals.averageAwardCount)
            }
          ]}
        />
        <p data-slot='record-note'>
          공고마다 1건을 참여 업체 수로 나눠 더했어요. 10곳이 넣은 공고는 0.1건이에요.
        </p>
      </div>
      <div data-slot='record-picture'>
        <AverageMonths months={months} />
      </div>
    </RecordTile>
  );
}

function AverageMonths({ months }: { readonly months: readonly FirmRecordMonth[] }) {
  const highest = Math.max(
    1,
    ...months.map(({ awardedCount, averageAwardCount }) =>
      Math.max(awardedCount, Number(averageAwardCount))
    )
  );
  return (
    <div className='relative'>
      <div aria-hidden data-slot='average-labels'>
        <span data-part='month'>월</span>
        <span>낙찰</span>
        <span>평균</span>
      </div>
      <ol
        aria-label='달마다 낙찰 수와 참여 업체 평균'
        data-slot='average-months'
        style={cssNumbers({ '--highest': highest })}
      >
        {months.map(({ month, awardedCount, averageAwardCount }) => (
          <li key={month}>
            <div
              aria-hidden
              data-slot='average-stack'
              style={cssNumbers({ '--average': averageAwardCount })}
            >
              <RecordBlocks name='awarded' count={awardedCount} />
              <i data-key='average' />
            </div>
            <span>
              {monthNumber(month)}
              <span data-part='unit'>월</span>
            </span>
            <b>
              <span className='sr-only'>낙찰 </span>
              {awardedCount}
            </b>
            <span>
              <span className='sr-only'>평균 </span>
              {averageAwardCount}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
