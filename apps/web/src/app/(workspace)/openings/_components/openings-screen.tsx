/** @module 책임: 전국 개찰 화면의 시작이다. 어느 날이 있는지 알려 주는 목록을 읽는 동안과 못 읽었을 때, 읽은 뒤를 고른다. */
'use client';

import { useOpeningLists } from '../_hooks/use-opening-lists';
import { ReadFailedMessage } from './board-message';
import { DayScreen } from './day-screen';
import { DayStage, OpeningsFrame } from './openings-frame';
import { OpeningsSkeleton } from './openings-skeleton';
import { PlainHeading } from './plain-heading';

export function OpeningsScreen() {
  const read = useOpeningLists();
  switch (read.kind) {
    case 'pending':
      return <OpeningsSkeleton />;
    case 'failed':
      return (
        <OpeningsFrame heading={<PlainHeading />}>
          <DayStage pane='picture'>
            <div data-slot='day-blank' />
            <ReadFailedMessage retry={read.retry} />
          </DayStage>
        </OpeningsFrame>
      );
    case 'ready':
      return <DayScreen lists={read.lists} />;
  }
}
