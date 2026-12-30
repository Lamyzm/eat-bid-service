/** @module 책임: 펼친 시계 — 왼쪽 큰 다이얼, 오른쪽 하루치 공고 목록 — 를 잇는다. 바늘 자리는 펼쳐 있는 동안만 산다. */
'use client';

import { useState } from 'react';

import { TileFull, TileSide } from '@/shared/ui/expand-board/tile-full';

import { Refreshing } from '@/app/(workspace)/home/_components/refreshing';
import type { IntakeLane } from '@/app/(workspace)/home/_utils/intake-mark';
import { useHourScroll } from '../hooks/use-hour-scroll';
import { useServerNow } from '../hooks/use-server-now';
import { dialHours, firstHour, hourOfNow, nextTime, type OpeningDay } from '../utils/opening-clock';
import { openingList, timeOfHour } from '../utils/opening-list';
import { DialLegend } from './dial-legend';
import { HourDial } from './hour-dial';
import { OpeningList } from './opening-list';

interface DayProps {
  readonly openingDay: OpeningDay;
  /** 크롬 확장을 연결했는가다. 연결하지 않은 계정은 개찰한 공고만 안다. */
  readonly connected: boolean;
  readonly asOf: string;
  /** 소식을 읽지 못한 갈래다. */
  readonly unreadLanes: readonly IntakeLane[];
}

export default function ClockFull({
  businessIds,
  refreshing,
  ...day
}: DayProps & {
  /** `openingDay`가 어느 사업장의 하루인가다. 응답에서 오므로 새 사업장의 공고를 기다리는 동안에는 앞 사업장이다. */
  readonly businessIds: readonly string[];
  readonly refreshing: boolean;
}) {
  return (
    <TileFull>
      <Refreshing active={refreshing}>
        {/* 사업장이나 날이 바뀌면 다른 공고라, 돌린 바늘과 내려 둔 자리와 편 줄을 잊고 다시 시작한다. */}
        <DayBoard key={`${day.openingDay.day}:${businessIds.join()}`} {...day} />
      </Refreshing>
    </TileFull>
  );
}

function DayBoard({ openingDay, connected, asOf, unreadLanes }: DayProps) {
  const now = useServerNow(asOf, 'minute');
  const [turned, setTurned] = useState<number | null>(null);
  const next = nextTime(openingDay, now);
  const { list, scrollToHour } = useHourScroll(next);
  // 바늘은 돌리기 전까지 다음 개찰을 가리킨다.
  const hour = turned ?? firstHour(openingDay, now);
  if (hour === null) return null;
  const hours = dialHours(openingDay, now);
  const notices = openingList(openingDay, now, unreadLanes);
  return (
    <>
      <TileSide
        description={
          connected
            ? '시간을 누르면 그 시간 공고로 이동해요'
            : '개찰 전 공고는 크롬 확장을 연결하면 나와요'
        }
      >
        <HourDial
          hours={hours}
          hour={hour}
          nowHour={hourOfNow(openingDay, now)}
          onPick={(picked) => {
            setTurned(picked);
            scrollToHour(picked);
          }}
        />
        <DialLegend hours={hours} />
      </TileSide>
      <OpeningList
        ref={list}
        list={notices}
        pointed={turned === null && next !== null ? next : timeOfHour(notices, hour)}
        asOf={asOf}
      />
    </>
  );
}
