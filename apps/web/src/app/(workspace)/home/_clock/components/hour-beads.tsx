/**
 * @module 책임: 접힌 다이얼의 구슬마다 짚거나 누를 자리를 겹치고, 공고 목록이 한 번에 한 시각만 뜨게 한다. 보이는 구슬은 다이얼(`dial-face.tsx`)이 그린다.
 */
'use client';

import { useEffect, useState, type CSSProperties } from 'react';

import type { ClockBoard } from '../utils/clock-board';
import { beadRadius, beadSpace, dialAngle, dialPlace, dialRange } from '../utils/dial-geometry';
import { shownOnChange, type ShownHour } from '../utils/shown-hour';
import { slotNote } from '../utils/slot-note';
import { HourBead, type BeadChange } from './hour-bead';
import { MoreNotices } from './more-notices';

export function HourBeads({
  board: { day, today, now, slots, picked, businessIds }
}: {
  readonly board: Pick<ClockBoard, 'day' | 'today' | 'now' | 'slots' | 'picked' | 'businessIds'>;
}) {
  const range = dialRange(slots);
  const [shown, setShown] = useState<ShownHour | null>(null);
  // 새로 읽은 공고에 그 시각이 없으면 목록도 사라진다. 고정만 남아 다른 시각을 막지 않게 한다.
  if (shown !== null && !slots.some(({ hour }) => hour === shown.hour)) setShown(null);
  // 떠난 화면은 지워지지 않고 숨는다(Activity). 가리켜 뜬 목록은 숨을 때 닫는다. 남기면 돌아왔을 때 마우스가 없는데도 떠 있다. 눌러 고정한 것은 그대로 둔다.
  useEffect(() => () => setShown((now) => (now?.isPinned ? now : null)), []);
  const changeShown = (hour: number, isOpening: boolean, details: BeadChange) => {
    const change = { hour, isOpening, reason: details.reason };
    // 고정한 동안 지나간 마우스는 Base UI에도 알리지 않는다. 알리면 목록을 가리켜 뜬 것으로 여겨 Tab이 목록 안으로 들어가지 않는다.
    if (shownOnChange(shown, change) === shown) details.cancel();
    setShown((now) => shownOnChange(now, change));
  };
  return (
    <div role='group' aria-label='마감 시각마다 공고 수' data-slot='hour-beads' data-press-inside>
      {slots.map((slot) => (
        <HourBead
          key={slot.hour}
          slot={slot}
          note={slotNote(slot, { day, today, now })}
          more={<MoreNotices slot={slot} day={day} picked={picked} />}
          isMany={businessIds.length > 1}
          isShown={shown?.hour === slot.hour}
          onShownChange={(isOpening, details) => changeShown(slot.hour, isOpening, details)}
          style={
            {
              ...dialPlace(dialAngle(slot.hour, range)),
              '--dial-bead': beadRadius(slot.count, range, 'face'),
              '--dial-space': `${beadSpace(range)}cqw`
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
