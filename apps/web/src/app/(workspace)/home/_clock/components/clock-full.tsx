/** @module 책임: 펼친 시계 — 왼쪽 큰 다이얼, 오른쪽 하루치 공고 목록 — 를 잇는다. 바늘 자리는 펼쳐 있는 동안만 산다. */
'use client';

import { useState } from 'react';

import { TileFull, TileSide } from '@/shared/ui/expand-board/tile-full';

import { Refreshing } from '@/app/(workspace)/home/_components/refreshing';
import { useServerNow } from '@/app/(workspace)/home/_hooks/use-server-now';
import { useHourScroll } from '../hooks/use-hour-scroll';
import { dialHours, firstHour, hourOfNow, nextHour, type OpeningDay } from '../utils/opening-clock';
import { openingList } from '../utils/opening-list';
import { DialLegend } from './dial-legend';
import { HourDial } from './hour-dial';
import { OpeningList } from './opening-list';

export default function ClockFull({
  openingDay,
  connected,
  asOf,
  refreshing
}: {
  readonly openingDay: OpeningDay;
  /** 크롬 확장을 연결했는가다. 연결하지 않은 계정은 개찰한 공고만 안다. */
  readonly connected: boolean;
  readonly asOf: string;
  readonly refreshing: boolean;
}) {
  const now = useServerNow(asOf, 'minute');
  const [picked, setPicked] = useState(() => firstHour(openingDay, now));
  const { list, scrollToHour } = useHourScroll(nextHour(openingDay, now));
  const hours = dialHours(openingDay, now);
  // 펼친 채로 사업장을 바꾸면 고른 시간대에 공고가 없을 수 있다. 그때는 처음 자리로 돌아간다.
  const hour = hours.some((entry) => entry.hour === picked) ? picked : firstHour(openingDay, now);
  if (hour === null) return null;
  return (
    <TileFull>
      <Refreshing active={refreshing}>
        <TileSide
          description={
            connected
              ? '시각을 누르면 그 시각 공고로 이동해요'
              : '개찰 전 공고는 크롬 확장을 연결하면 나와요'
          }
        >
          <HourDial
            hours={hours}
            hour={hour}
            nowHour={hourOfNow(openingDay, now)}
            onPick={(next) => {
              setPicked(next);
              scrollToHour(next);
            }}
          />
          <DialLegend hours={hours} />
        </TileSide>
        <OpeningList ref={list} list={openingList(openingDay, now)} hour={hour} asOf={asOf} />
      </Refreshing>
    </TileFull>
  );
}
