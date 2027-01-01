/** @module 책임: 이 공고의 보고서를 A4 두 쪽 차례로 그린다 — 공고와 내 사업장, 지난 낙찰, 지역 낙찰률, 명단. 화면에는 보이지 않고 인쇄할 때만 보인다. */
import type { ReactNode } from 'react';

import { customerStateCopy } from '@eatbid/state-words';

import { kstDateTextOf, kstTimeOf } from '@/shared/lib/instant-clock';
import { formatCount, formatValuePercent } from '@/shared/lib/number-format';

import { faceSeries } from '@/app/(workspace)/auctions/[auctionId]/_past/utils/past-series';
import {
  faceRounds,
  isBanded,
  shownIndexOf
} from '@/app/(workspace)/auctions/[auctionId]/_past/utils/past-view';
import { PAST_TILE } from '@/app/(workspace)/auctions/[auctionId]/_past/utils/tile';
import { regionTitle } from '@/app/(workspace)/auctions/[auctionId]/_region/utils/tile';
import { noticeFacts } from '@/app/(workspace)/auctions/[auctionId]/_utils/facts';
import type { ReadState } from '@/app/(workspace)/auctions/[auctionId]/_utils/read-state';
import { STAGE_TEXT } from '@/app/(workspace)/auctions/[auctionId]/_utils/stage';
import type { Report } from '../hooks/use-report';
import type { OwnSheet } from '../utils/own-rows';
import { pastSheet } from '../utils/past-sheet';
import { MarketChart, PastChart } from './report-charts';
import './report.css';

const USUAL_FLOOR_RATE = 90;

export function ReportSheet({ report }: { readonly report: Report }) {
  const { notice, now, stage, own, roster } = report;
  const [, ...facts] = noticeFacts(notice);
  const winner = roster?.kind === 'ready' ? roster.value.find(({ won }) => won) : undefined;
  const { hour, minute } = kstTimeOf(now);
  const [year, month, day] = kstDateTextOf(now).split('-').map(Number);
  return (
    <section data-slot='auction-report' aria-label='보고서'>
      <header>
        <h1>{[notice.school, notice.itemLabel].filter((part) => part !== null).join(' ')}</h1>
        <p>{notice.title}</p>
        <p>{[notice.displayBidNo, ...facts].filter((fact) => fact !== null).join(', ')}</p>
      </header>
      <h2>
        {winner === undefined
          ? STAGE_TEXT[stage]
          : `낙찰 ${formatValuePercent(winner.rate.text)} ${winner.name}`}
      </h2>
      <Part title='사업장' state={report.registered}>
        {() => <OwnTable sheet={own} />}
      </Part>
      {report.unread ? (
        <p>{customerStateCopy('block.read-failed', { subject: 'eatbid 값' }).title}</p>
      ) : null}
      <Past report={report} />
      <Region report={report} />
      {roster === null ? null : (
        <Part title='명단' state={roster}>
          {(rows) => (
            <>
              <h2 data-part='page'>명단 {formatCount(rows.length, '곳')}</h2>
              <ol data-part='roster'>
                {rows.map(({ key, place, low, name, rate, businessId }) => (
                  <li key={key} data-mine={businessId === null ? undefined : ''}>
                    <span>{low ? '미달' : place}</span>
                    <b>{name}</b>
                    <span>{formatValuePercent(rate.text)}</span>
                  </li>
                ))}
              </ol>
            </>
          )}
        </Part>
      )}
      <footer>
        eatbid, 낙찰률은 기초금액 대비예요. {year}년 {month}월 {day}일{' '}
        {String(hour).padStart(2, '0')}:{String(minute).padStart(2, '0')}에 만들었어요.
      </footer>
    </section>
  );
}

/** 못 읽은 내용은 빠뜨리지 않고 못 읽었다고 적는다. */
function Part<Value>({
  title,
  state,
  children
}: {
  readonly title: string;
  readonly state: ReadState<Value>;
  readonly children: (value: Value) => ReactNode;
}) {
  if (state.kind === 'ready') return children(state.value);
  return (
    <>
      <h2>{title}</h2>
      <p>{customerStateCopy('block.read-failed', { subject: title }).title}</p>
    </>
  );
}

function OwnTable({ sheet }: { readonly sheet: OwnSheet }) {
  if (sheet.rows.length === 0) return null;
  return (
    <table>
      <thead>
        <tr>
          <th scope='col'>사업장</th>
          {sheet.heads.map((head) => (
            <th key={head} scope='col'>
              {head}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {sheet.rows.map(({ key, name, cells }) => (
          <tr key={key}>
            <th scope='row'>{name}</th>
            {cells.map((cell, index) => (
              <td key={sheet.heads[index]}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Past({ report }: { readonly report: Report }) {
  const { notice, stage, standing, values } = report;
  const open = { auctionId: notice.auctionId, failed: stage === 'failed' };
  return (
    <Part title={PAST_TILE.title} state={report.rounds}>
      {(found) => {
        const rounds = faceRounds(found, notice.openedAt);
        if (rounds.length === 0) return null;
        const series = faceSeries(rounds, standing, values, { now: null, isReading: false });
        const { heads, rows } = pastSheet(rounds, series);
        const active = shownIndexOf(rounds, [notice.auctionId], notice.openedAt);
        return (
          <>
            <h2>
              {PAST_TILE.title} {formatCount(rounds.length)}
            </h2>
            <PastChart
              rounds={rounds}
              active={active}
              banded={isBanded(rounds[active], open)}
              series={series}
            />
            <table data-part='past'>
              <thead>
                <tr>
                  <th scope='col'>개찰일</th>
                  {heads.map(({ key, date }) => (
                    <th key={key} scope='col'>
                      {date}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ name, cells }) => (
                  <tr key={name}>
                    <th scope='row'>{name}</th>
                    {cells.map((cell, index) => (
                      <td key={heads[index]?.key}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        );
      }}
    </Part>
  );
}

function Region({ report }: { readonly report: Report }) {
  const { notice, reference } = report;
  const title = regionTitle(notice);
  // 하한율이 다른 공고의 낙찰값은 같은 축에 세우지 않는다.
  const shown = reference?.floorRate === notice.floorRate ? reference : null;
  return (
    <Part title={title} state={report.market}>
      {(market) =>
        market === null || market.median === null ? null : (
          <>
            <h2>
              {title}, 지난 1년 {formatCount(market.total)}
            </h2>
            <MarketChart
              market={market}
              floorRate={Number(notice.floorRate ?? USUAL_FLOOR_RATE)}
              reference={shown?.rate ?? null}
            />
            <p>
              가운데 값 {formatValuePercent(market.median)}
              {shown === null ? null : `, ${shown.name} ${formatValuePercent(shown.rate.text)}`}
            </p>
          </>
        )
      }
    </Part>
  );
}
