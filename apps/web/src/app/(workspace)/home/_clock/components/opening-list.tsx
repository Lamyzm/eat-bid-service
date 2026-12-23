/**
 * @module 책임: 펼친 시계의 오른쪽 자료 판 — 다음 개찰까지 남은 시간과, 하루치 공고를 개찰 시각마다 묶은 목록 — 을 그린다. 결과가 나온 공고는 결과 줄로, 기다리는
 * 공고는 내가 넣은 값으로 보인다.
 */
'use client';

import type { Ref } from 'react';

import { TileSheet } from '@/shared/ui/expand-board/tile-full';

import { OpenedNoticeRow } from '@/app/(workspace)/home/_components/opened-notice-row';
import { useHomeBusinesses } from '@/app/(workspace)/home/_hooks/use-home-businesses';
import type { WaitingNotice } from '@/app/(workspace)/home/_utils/notices';
import {
  timeOfHour,
  waitingColumns,
  type HeadNote,
  type OpeningList as List,
  type TimeGroup
} from '../utils/opening-list';
import { Countdown } from './countdown';
import { TimeSection } from './time-section';
import { WaitingList } from './waiting-list';
import { WaitingTable } from './waiting-table';

export function OpeningList({
  list,
  hour,
  asOf,
  ref
}: {
  readonly list: List;
  /** 바늘이 가리킨 시간대다. 그 시간대가 시작하는 시각 옆에 점을 찍는다. */
  readonly hour: number;
  readonly asOf: string;
  /** 시간대로 옮겨 갈 때 묶음을 찾을 자리다. */
  readonly ref: Ref<HTMLDivElement>;
}) {
  const { head, opened, waiting } = list;
  const pointed = timeOfHour(list, hour);
  return (
    <TileSheet
      title={head.title}
      description={head.note === null ? undefined : <NoteText note={head.note} asOf={asOf} />}
    >
      {/* 다음 개찰이 하루의 마지막이어도 목록이 줄의 시작에서 멈추도록 한 줄 높이를 남긴다. */}
      <div ref={ref} className='pb-28'>
        {opened.map((group) => (
          <TimeSection key={group.time} group={group} pointed={group.time === pointed}>
            <ul>
              {group.notices.map((notice) => (
                <OpenedNoticeRow key={notice.auctionId} notice={notice} />
              ))}
            </ul>
          </TimeSection>
        ))}
        <WaitingNotices groups={waiting} pointed={pointed} />
      </div>
    </TileSheet>
  );
}

/** 넣은 사업장이 적으면 사업장마다 한 열인 표로, 많으면 공고 아래에 이름과 값을 늘어놓는다. */
function WaitingNotices({
  groups,
  pointed
}: {
  readonly groups: readonly TimeGroup<WaitingNotice>[];
  /** 바늘이 가리킨 묶음의 시각이다. */
  readonly pointed: string | null;
}) {
  const { businesses } = useHomeBusinesses();
  if (groups.length === 0) return null;
  const columns = waitingColumns(
    groups.flatMap((group) => group.notices),
    businesses.map((business) => business.businessId)
  );
  if (columns === null) return <WaitingList groups={groups} pointed={pointed} />;
  return <WaitingTable groups={groups} columns={columns} pointed={pointed} />;
}

function NoteText({ note, asOf }: { readonly note: HeadNote; readonly asOf: string }) {
  if (note.kind === 'text') return <p>{note.text}</p>;
  return (
    <p>
      <Countdown openedAt={note.openedAt} asOf={asOf} /> 뒤에 개찰해요
    </p>
  );
}
