/** @module 책임: 낙찰 업체 바로 다음 순위였던 공고를 네모 한 줄, 가장 가까운 셋, 펼치면 보이는 나머지로 그린다(ADR 0163). */
import type { FirmRecordNextRank } from '@eatbid/contracts/api/v1/firm-records';

import {
  formatCount,
  formatPercent,
  formatWonAmount,
  groupDigits
} from '@/shared/lib/number-format';
import { Icons } from '@/shared/ui/icons';

import { closeNoticeCount, gapLengths, gapWords } from '../utils/next-rank-words';
import { fullDateText } from '../utils/period-words';
import { cssNumbers, RecordTile } from './record-tile';
import './next-rank.css';

const CARD_COUNT = 3;
const TITLE_ID = 'record-next-rank';
const UNNAMED_ORGANIZATION = '이름 없는 기관';

export function NextRankTile({
  count,
  notices
}: {
  readonly count: number;
  readonly notices: readonly FirmRecordNextRank[];
}) {
  const close = closeNoticeCount(notices);
  const cards = notices.slice(0, CARD_COUNT);
  const rest = notices.slice(CARD_COUNT);
  const lengths = gapLengths(cards);
  return (
    <RecordTile name='next-rank' tone='amber' labelledBy={TITLE_ID}>
      <div data-slot='next-rank-head'>
        <h2 id={TITLE_ID}>낙찰 업체 바로 다음 순위 {formatCount(count)}</h2>
        <div data-slot='next-rank-close'>
          <div aria-hidden data-slot='next-rank-squares'>
            {notices.map((notice, index) => (
              <i key={index} data-close={index < close ? '' : undefined} />
            ))}
          </div>
          {close === 0 ? null : (
            <p className='tabular-nums'>
              <b>{formatCount(close)}</b>은 낙찰 값과 1,000원 안쪽 차이였어요.
            </p>
          )}
        </div>
      </div>
      <div data-slot='next-rank-cards'>
        {cards.map((notice, index) => (
          <NextRankCard key={index} notice={notice} gap={lengths[index] ?? 0} />
        ))}
      </div>
      {rest.length === 0 ? null : (
        <details data-slot='next-rank-rest'>
          <summary>
            나머지 {formatCount(rest.length)} 보기
            <Icons.chevronDown aria-hidden />
          </summary>
          <ul className='tabular-nums'>
            {rest.map((notice, index) => {
              const { main, rate } = gapWords(notice);
              return (
                <li key={index}>
                  <b>{notice.organizationLabel ?? UNNAMED_ORGANIZATION}</b>
                  <b>{main}</b>
                  <small>{fullDateText(notice.openedOn)}</small>
                  <small>{rate}</small>
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </RecordTile>
  );
}

function NextRankCard({
  notice,
  gap
}: {
  readonly notice: FirmRecordNextRank;
  readonly gap: number;
}) {
  const { main, rate } = gapWords(notice);
  return (
    <article data-slot='next-rank-card' className='tabular-nums'>
      <header>
        <div>
          <h3>{notice.organizationLabel ?? UNNAMED_ORGANIZATION}</h3>
          <p>{fullDateText(notice.openedOn)} 개찰</p>
          <p>참여 {groupDigits(notice.rosterSize)}곳</p>
        </div>
        <p data-part='gap'>
          {main}
          <small>{rate === null ? '차이' : `${rate} 차이`}</small>
        </p>
      </header>
      <div aria-hidden data-slot='next-rank-ruler' style={cssNumbers({ '--gap': gap })}>
        <i />
        <i />
      </div>
      <dl>
        <PlacedValue
          label='낙찰 값'
          amount={notice.awardedAmount?.amount}
          rate={notice.awardedRate.value}
        />
        <PlacedValue
          label='넣은 값'
          amount={notice.ownAmount?.amount}
          rate={notice.ownRate.value}
        />
      </dl>
      {notice.title === null ? null : <p data-part='title'>{notice.title}</p>}
    </article>
  );
}

function PlacedValue({
  label,
  amount,
  rate
}: {
  readonly label: string;
  readonly amount: string | undefined;
  readonly rate: string;
}) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        {amount === undefined ? '금액 모름' : formatWonAmount(amount)}
        <small>{formatPercent(rate)}</small>
      </dd>
    </div>
  );
}
