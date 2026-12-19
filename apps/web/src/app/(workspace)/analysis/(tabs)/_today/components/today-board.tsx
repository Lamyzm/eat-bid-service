/**
 * @module 책임: 오늘 수집 판을 조립한다 — 수집 표지 읽기, 자동 반영 멈춤, 시도 거름, 두 갈래 읽기를 한 곳에서 묶어 머리 띠·두 칸·시도
 * 판·회차 띠 자리에 놓는다. 칸의 자리는 판 꼴 CSS가 정한다.
 */
'use client';

import { customerStateCopy } from '@eatbid/state-words';
import { useCallback, useState } from 'react';

import type {
  IntakeStatusV1Response,
  IntakeTodayNoticeRow,
  IntakeTodayResultRow,
  IntakeTodayV1Response
} from '@/api/intake';
import { useIntakeStatus, usePause } from '@/capabilities/live-intake';
import { Button } from '@/shared/ui/button';

import { useSidoFilter } from '../hooks/use-sido-filter';
import { useTodayLane } from '../hooks/use-today-lane';
import { presentBand } from '../utils/present-band';
import {
  latestRunIdOf,
  noticeRowView,
  presentTodayGroups,
  resultRowView,
  type NoticeRowView,
  type ResultRowView
} from '../utils/present-today-lists';
import { presentTodaySidos } from '../utils/present-today-sidos';
import { presentTodaySummary } from '../utils/present-today-summary';
import { NewNoticeRow } from './new-notice-row';
import { ResultRow } from './result-row';
import { RoundBand } from './round-band';
import { SidoFilterPanel } from './sido-filter-panel';
import { TodayLanePanel } from './today-lane-panel';
import { TodaySummary } from './today-summary';

const noticeRowsOf = (response: IntakeTodayV1Response): readonly IntakeTodayNoticeRow[] =>
  response.kind === 'notices' ? response.rows : [];
const resultRowsOf = (response: IntakeTodayV1Response): readonly IntakeTodayResultRow[] =>
  response.kind === 'results' ? response.rows : [];

/** 표지 시점: 활성 build와 마지막 발행 회차. 회차만 끝나도(build 전) 띠·숫자를 다시 읽고, build가 바뀌면 줄도 받는다. */
function markOf(status: IntakeStatusV1Response | null, lane: 'notices' | 'results'): string | null {
  if (status === null) return null;
  const build =
    lane === 'notices' ? status.visible.openAuctionBuildId : status.visible.roundSummaryBuildId;
  return `${build ?? '-'}:${status[lane].lastPublishedAt ?? '-'}`;
}

export function TodayBoard({
  notices: initialNotices,
  results: initialResults
}: {
  readonly notices: IntakeTodayV1Response;
  readonly results: IntakeTodayV1Response;
}) {
  const read = useIntakeStatus();
  const status = read.kind === 'ready' ? read.status : null;
  const pause = usePause();
  const filter = useSidoFilter();
  const [reading, setReading] = useState({ notices: false, results: false });
  const readNotices = useCallback(
    (value: boolean) => setReading((current) => ({ ...current, notices: value })),
    []
  );
  const readResults = useCallback(
    (value: boolean) => setReading((current) => ({ ...current, results: value })),
    []
  );

  const notices = useTodayLane({
    kind: 'notices',
    sido: filter.sido,
    initial: initialNotices,
    rowsOf: noticeRowsOf,
    buildId: status?.visible.openAuctionBuildId ?? null,
    mark: markOf(status, 'notices'),
    polledAt: status?.asOf ?? null,
    hold: pause.paused || reading.notices
  });
  const results = useTodayLane({
    kind: 'results',
    sido: filter.sido,
    initial: initialResults,
    rowsOf: resultRowsOf,
    buildId: status?.visible.roundSummaryBuildId ?? null,
    mark: markOf(status, 'results'),
    polledAt: status?.asOf ?? null,
    hold: pause.paused || reading.results
  });

  const asOf = status?.asOf ?? null;
  const summary = presentTodaySummary({
    status,
    notices: { response: notices.overview, batch: notices.live.batch, queued: notices.live.queue.length },
    results: { response: results.overview, batch: results.live.batch, queued: results.live.queue.length },
    paused: pause.paused
  });
  const sidos = presentTodaySidos(notices.overview.bySido, filter.sido);
  const band = presentBand({ notices: notices.overview.runs, results: results.overview.runs, asOf });
  const prefix = sidos.selectedName === null ? '' : `${sidos.selectedName}만 · `;
  const clearFilter =
    filter.sido === null ? undefined : (
      <Button variant='neutral' size='md' onClick={filter.clear}>
        전국 보기
      </Button>
    );

  // 시도를 걸러 비었으면 "오늘 없음"이 아니라 "이 조건에 없음"이다 — 전국에는 줄이 있을 수 있다.
  const emptyOf = (code: 'block.empty.today-notices' | 'block.empty.today-results') =>
    clearFilter === undefined
      ? { title: customerStateCopy(code).title }
      : { title: customerStateCopy('block.empty.work-filtered').title, action: clearFilter };

  const noticeGroups = presentTodayGroups<IntakeTodayNoticeRow, NoticeRowView>(
    {
      rows: [...notices.live.rows, ...notices.tail],
      expansions: notices.expansions,
      latestRunId: latestRunIdOf(notices.overview.runs),
      asOf
    },
    (row) => noticeRowView(row, { latestRunId: latestRunIdOf(notices.overview.runs), asOf })
  );
  const resultGroups = presentTodayGroups<IntakeTodayResultRow, ResultRowView>(
    {
      rows: [...results.live.rows, ...results.tail],
      expansions: results.expansions,
      latestRunId: latestRunIdOf(results.overview.runs),
      asOf
    },
    (row) => resultRowView(row, { latestRunId: latestRunIdOf(results.overview.runs), asOf })
  );

  return (
    <div className='today-frame'>
      <div className='today-board'>
        <TodaySummary view={summary} onTogglePause={pause.toggle} />
        <TodayLanePanel<NoticeRowView>
          id='today-notices'
          className='today-notices'
          title='새 공고'
          basis={`${prefix}받은 시각 순 · 기초금액`}
          header={summary.notices.header}
          groups={noticeGroups}
          flash={notices.live.flash}
          focus={notices.live.focus}
          onRelease={notices.live.release}
          onReadingChange={readNotices}
          onExpand={notices.expand}
          renderRow={(row) => <NewNoticeRow row={row} />}
          more={notices.more}
          extended={notices.extended}
          endText='오늘 받은 공고를 모두 봤어요'
          empty={emptyOf('block.empty.today-notices')}
        />
        <TodayLanePanel<ResultRowView>
          id='today-results'
          className='today-results'
          title='개찰 결과'
          basis={`${prefix}받은 시각 순 · 낙찰 값 · 개찰 시각`}
          header={summary.results.header}
          groups={resultGroups}
          flash={results.live.flash}
          focus={results.live.focus}
          onRelease={results.live.release}
          onReadingChange={readResults}
          onExpand={results.expand}
          renderRow={(row) => <ResultRow row={row} />}
          more={results.more}
          extended={results.extended}
          endText='오늘 받은 결과를 모두 봤어요'
          empty={emptyOf('block.empty.today-results')}
        />
        <SidoFilterPanel view={sidos} onToggle={filter.toggle} onClear={filter.clear} />
        <RoundBand view={band} />
      </div>
    </div>
  );
}
