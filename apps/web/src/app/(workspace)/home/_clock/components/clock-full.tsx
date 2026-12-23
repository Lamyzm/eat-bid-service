/** @module 책임: 펼친 시계 — 왼쪽 큰 다이얼, 오른쪽 하루치 공고 목록 — 를 잇는다. 바늘 자리는 펼쳐 있는 동안만 산다. */
'use client';

import { useState } from 'react';

import { TileFull, TileSide } from '@/shared/ui/expand-board/tile-full';

import { Refreshing } from '@/app/(workspace)/home/_components/refreshing';
import { usePickedBusinesses } from '@/app/(workspace)/home/_hooks/use-picked-businesses';
import { useServerNow } from '@/app/(workspace)/home/_hooks/use-server-now';
import { useHourScroll } from '../hooks/use-hour-scroll';
import { dialHours, firstHour, hourOfNow, nextTime, type OpeningDay } from '../utils/opening-clock';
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
  const { picked: businesses } = usePickedBusinesses();
  // 새 사업장의 공고가 올 때까지는 앞 사업장의 하루라, 다 읽은 때에도 처음 자리로 다시 간다.
  const day = `${openingDay.day}:${businesses.join()}:${refreshing}`;
  const [turned, setTurned] = useState<{ readonly day: string; readonly hour: number } | null>(
    null
  );
  const { list, scrollToHour } = useHourScroll({ nextTime: nextTime(openingDay, now), day });
  // 바늘은 돌리기 전까지 다음 개찰을 가리킨다. 사업장을 바꾸면 돌린 자리는 잊는다.
  const hour = turned?.day === day ? turned.hour : firstHour(openingDay, now);
  if (hour === null) return null;
  const hours = dialHours(openingDay, now);
  return (
    <TileFull>
      <Refreshing active={refreshing}>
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
            onPick={(next) => {
              setTurned({ day, hour: next });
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
