/**
 * @module 책임: 하루의 마감 시각을 가로줄에 놓는다. 구슬이 클수록 공고가 많고, 지금까지의 줄이 희게 찬다. 구슬은 HTML이라 칸이 좁아져도 글자가 12px 아래로
 * 내려가지 않는다.
 */
'use client';

import { Fragment, useRef, type CSSProperties } from 'react';

import { RowFill } from '@/shared/ui/grow-bar';

import { pinOnChange } from '../utils/bead-pin';
import type { ClockBoard } from '../utils/clock-board';
import { slotNote } from '../utils/slot-note';
import { hourGap, hourOfNow, hourRange, hourShare, hoursIn, noteRoom } from '../utils/hour-line';
import { HourBead } from './hour-bead';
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
  const pin = useRef<number | null>(null);
  /** 판이 여닫히려 할 때 고정을 옮기고, 이번 여닫힘을 막을지 돌려준다. */
  const isStopped = (hour: number, isOpening: boolean, reason: string) => {
    // 고정한 시각이 줄에서 사라지면 판도 함께 없어진다. 고정만 남아 다른 시각을 막지 않게 한다.
    const pinned = pin.current !== null && slotOf.has(pin.current) ? pin.current : null;
    const next = pinOnChange({ pinned, hour, isOpening, reason });
    pin.current = next.pinned;
    return next.isStopped;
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
              isStopped={isStopped}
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
