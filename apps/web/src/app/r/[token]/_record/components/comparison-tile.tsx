/** @module 책임: 같은 공고에 eatbid 값으로 넣었을 때의 낙찰 수를 실제와 달마다 견주고, 견줄 수 없으면 까닭을 적는다(ADR 0163). */
import type { FirmRecordComparison, FirmRecordTotals } from '@eatbid/contracts/api/v1/firm-records';

import { monthNumber } from '@/shared/lib/kst-text';
import { formatCount, groupDigits } from '@/shared/lib/number-format';

import { leftOutNotices, monthChanges, type ComparedRecord } from '../utils/comparison-words';
import { monthSpan } from '../utils/period-words';
import { cssNumbers, RecordBlocks, RecordPair, RecordTile } from './record-tile';
import './month-pictures.css';

const TITLE_ID = 'record-comparison';

const MISSING_REASON = {
  'not-published': '이 기간의 eatbid 값은 아직 계산하지 않았어요.',
  'no-comparable-notice': '비교할 수 있는 하한율 90% 공고가 없어요.'
} as const;

export function ComparisonTile({
  totals,
  comparison
}: {
  readonly totals: FirmRecordTotals;
  readonly comparison: FirmRecordComparison;
}) {
  return (
    <RecordTile name='comparison' tone='teal' labelledBy={TITLE_ID}>
      <div data-slot='record-lead'>
        <h2 id={TITLE_ID}>eatbid 값으로 넣었다면</h2>
        <p data-slot='record-note'>eatbid는 학교급식 공고에 넣을 값을 계산해 주는 서비스예요.</p>
        {comparison.status === 'compared' ? <ComparedCounts compared={comparison} /> : null}
      </div>
      <div data-slot='record-side'>
        {comparison.status === 'compared' ? (
          <ComparedMonths compared={comparison} totals={totals} />
        ) : (
          <p data-slot='record-note'>{MISSING_REASON[comparison.status]}</p>
        )}
      </div>
    </RecordTile>
  );
}

function ComparedCounts({ compared }: { readonly compared: ComparedRecord }) {
  const { total, months } = compared;
  const first = months[0]?.month ?? '';
  const last = months.at(-1)?.month ?? '';
  return (
    <>
      <RecordPair
        items={[
          { name: 'awarded', label: '실제 낙찰', value: groupDigits(total.actualAwardCount) },
          { name: 'eatbid', label: 'eatbid 값', value: groupDigits(total.eatbidAwardCount) }
        ]}
      />
      <p data-slot='record-note'>
        {monthSpan(first, last)} 하한율 90% 공고 {formatCount(total.comparedBidCount)}을 비교했어요.
      </p>
    </>
  );
}

function ComparedMonths({
  compared: { total, months },
  totals
}: {
  readonly compared: ComparedRecord;
  readonly totals: FirmRecordTotals;
}) {
  const highest = Math.max(
    1,
    ...months.map(({ actualAwardCount, eatbidAwardCount }) =>
      Math.max(actualAwardCount, eatbidAwardCount)
    )
  );
  const changes = monthChanges(months);
  const leftOut = leftOutNotices(totals, total);
  return (
    <>
      <div data-slot='record-picture'>
        <ol
          aria-label='달마다 실제 낙찰과 eatbid 값의 낙찰'
          data-slot='compared-months'
          style={cssNumbers({ '--highest': highest, '--months': months.length })}
        >
          {months.map(({ month, actualAwardCount, eatbidAwardCount }) => (
            <li key={month}>
              <span data-part='month'>{monthNumber(month)}월</span>
              <p>
                <span className='sr-only'>실제 낙찰 </span>
                <RecordBlocks name='awarded' count={actualAwardCount} />
                {actualAwardCount}
              </p>
              <p>
                <span className='sr-only'>eatbid 값 </span>
                <RecordBlocks name='eatbid' count={eatbidAwardCount} />
                {eatbidAwardCount}
              </p>
            </li>
          ))}
        </ol>
      </div>
      <p data-slot='compared-changes'>
        <span>
          늘어난 달 <b>{changes.more}</b>
        </span>
        <span>
          같은 달 <b>{changes.same}</b>
        </span>
        <span>
          줄어든 달 <b>{changes.fewer}</b>
        </span>
      </p>
      {leftOut === null ? null : (
        <p data-slot='record-note'>
          비교에 넣지 않은 공고는 {formatCount(leftOut.bidCount)}이고, 그 가운데 낙찰은{' '}
          {formatCount(leftOut.awardedCount)}이에요.
        </p>
      )}
    </>
  );
}
