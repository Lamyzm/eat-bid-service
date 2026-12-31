/**
 * @module 책임: 하루의 마감 시각을 가로줄에 놓는다. 구슬이 클수록 공고가 많고, 지금까지의 줄이 희게 찬다. 구슬은 HTML이라 칸이 좁아져도 글자가 12px 아래로
 * 내려가지 않는다.
 */
'use client';

import { Fragment, useEffect, useState, type CSSProperties } from 'react';

import { RowFill } from '@/shared/ui/grow-bar';

import type { ClockBoard } from '../utils/clock-board';
import { slotNote } from '../utils/slot-note';
import { hourGap, hourOfNow, hourRange, hourShare, hoursIn, noteRoom } from '../utils/hour-line';
import { shownOnChange, type ShownHour } from '../utils/shown-hour';
import { HourBead, type BeadChange } from './hour-bead';
import { MoreNotices } from './more-notices';
import './hour-line.css';

export function HourLine({
  board: { day, today, now, slots, picked, businessIds }
}: {
  readonly board: Pick<ClockBoard, 'day' | 'today' | 'now' | 'slots' | 'picked' | 'businessIds'>;
}) {
  const range = hourRange(slots.map(({ hour }) => hour));
  const nowHour = hourOfNow(day, now);
  const hours = hoursIn(range);
  const slotOf = new Map(slots.map((slot) => [slot.hour, slot]));
  const taken = [...slotOf.keys()];
  const [shown, setShown] = useState<ShownHour | null>(null);
  // 새로 읽은 공고에 그 시각이 없으면 목록도 사라진다. 고정만 남아 다른 시각을 막지 않게 한다.
  if (shown !== null && !slotOf.has(shown.hour)) setShown(null);
  // 떠난 화면은 지워지지 않고 숨는다(Activity). 가리켜 뜬 목록은 숨을 때 닫는다. 남기면 돌아왔을 때 마우스가 없는데도 떠 있다. 눌러 고정한 것은 그대로 둔다.
  useEffect(() => () => setShown((now) => (now?.isPinned ? now : null)), []);
  const changeShown = (hour: number, isOpening: boolean, details: BeadChange) => {
    const change = { hour, isOpening, reason: details.reason };
    // 고정한 동안 지나간 마우스는 Base UI에도 알리지 않는다. 알리면 목록을 가리켜 뜬 것으로 여겨 Tab이 목록 안으로 들어가지 않는다.
    if (shownOnChange(shown, change) === shown) details.cancel();
    setShown((now) => shownOnChange(now, change));
  };
  return (
    <div
      role='group'
      aria-label='마감 시각마다 공고 수'
      data-slot='hour-line'
      data-press-inside
      style={{ '--hour-steps': hours.length - 1 } as CSSProperties}
    >
      <span aria-hidden data-slot='hour-track'>
        <RowFill
          share={nowHour === null ? 0 : hourShare(nowHour, range)}
          className='rounded-full bg-tile-mark'
        />
      </span>
      {hours.map((hour) => {
        const slot = slotOf.get(hour);
        const place = {
          '--hour-share': hourShare(hour, range).toFixed(4),
          '--hour-count': slot?.count ?? 0,
          '--hour-gap': hourGap(hour, taken)
        } as CSSProperties;
        if (slot === undefined)
          return (
            <span key={hour} aria-hidden data-slot='hour-name' data-empty style={place}>
              {hour}시
            </span>
          );
        return (
          <Fragment key={hour}>
            <span aria-hidden data-slot='hour-name' data-state={slot.state} style={place}>
              {hour}시
            </span>
            <HourBead
              slot={slot}
              note={slotNote(slot, { day, today, now })}
              more={<MoreNotices slot={slot} day={day} picked={picked} />}
              isMany={businessIds.length > 1}
              isShown={shown?.hour === hour}
              onShownChange={(isOpening, details) => changeShown(hour, isOpening, details)}
              style={place}
            />
            {slot.note === null ? null : (
              <span
                aria-hidden
                data-slot='hour-note'
                data-won={slot.note.kind === 'won' || undefined}
                style={
                  { ...place, '--note-room': noteRoom(slot, slots).toFixed(2) } as CSSProperties
                }
              >
                {slot.note.text}
              </span>
            )}
          </Fragment>
        );
      })}
    </div>
  );
}
