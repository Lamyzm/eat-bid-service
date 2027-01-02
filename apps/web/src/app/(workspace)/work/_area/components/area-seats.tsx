/** @module 책임: 한 시도의 시군구를 실제 위치를 어림한 자리의 타일로 그린다. 시도 전체와 참가제한지역이 적히지 않은 공고도 여기서 켜고 끈다. */
'use client';

import type { CSSProperties } from 'react';

import type { Area } from '@/entities/open-notice/utils/areas';
import { seatNameOf } from '@/entities/sido-map/utils/seat-picture';
import { formatCount, groupDigits } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';
import { Toggle } from '@/shared/ui/toggle';

import type { AreaButton, SidoBoard } from '../utils/present-area-full';

/** 칸 색 위의 단추다. 켜지면 진한 파랑이다. */
const TONE =
  'cursor-pointer bg-tile-open text-tile-ink tabular-nums hover:bg-panel hover:text-tile-ink aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary/90';

export function AreaSeats({
  board: { name, whole, columns, rows, seats, note },
  isNaming,
  unknown,
  onToggle,
  onUnknown,
  onOthers
}: {
  readonly board: SidoBoard;
  /** 마감 전 공고가 없는 시군구의 이름을 읽는 중이다. */
  readonly isNaming: boolean;
  /** 참가제한지역이 적히지 않은 공고다. 고를 것이 없으면 null이다. */
  readonly unknown: { readonly count: number; readonly on: boolean } | null;
  readonly onToggle: (area: Area) => void;
  readonly onUnknown: (on: boolean) => void;
  readonly onOthers: () => void;
}) {
  return (
    <>
      <div data-slot='area-head'>
        {whole === null ? <b>{name}</b> : <WholeToggle whole={whole} onToggle={onToggle} />}
        <Button
          variant='ghost'
          className={`${TONE} h-10 rounded-control px-3.5 text-label font-bold max-lg:h-11`}
          onClick={onOthers}
        >
          다른 시도 고르기
          <Icons.chevronRight aria-hidden className='size-4' />
        </Button>
      </div>
      {seats.length === 0 ? null : (
        <ul
          data-slot='seat-grid'
          aria-label={`${name} 시군구 고르기`}
          aria-busy={isNaming}
          style={{ '--columns': columns, '--rows': rows } as CSSProperties}
        >
          {seats.map(({ code, seat, button }) => (
            <li key={code} style={{ gridArea: `${seat.row} / ${seat.column}` }}>
              {button === null ? null : (
                <Toggle
                  aria-label={`${button.name} ${formatCount(button.count)}`}
                  pressed={button.on}
                  onPressedChange={() => onToggle(button.area)}
                  className={`${TONE} size-full min-w-0 flex-col gap-0 rounded-control p-0`}
                >
                  <span>{seatNameOf(button.name)}</span>
                  <b>{groupDigits(button.count)}</b>
                </Toggle>
              )}
            </li>
          ))}
        </ul>
      )}
      {note === null ? null : <p data-slot='area-note'>{note}</p>}
      {unknown === null ? null : (
        <Toggle
          pressed={unknown.on}
          onPressedChange={onUnknown}
          className={`${TONE} h-10 flex-none self-start rounded-control px-4 text-label font-bold max-lg:h-11`}
        >
          참가제한지역 모름 {formatCount(unknown.count)}
        </Toggle>
      )}
    </>
  );
}

function WholeToggle({
  whole: { area, name, count, on },
  onToggle
}: {
  readonly whole: AreaButton;
  readonly onToggle: (area: Area) => void;
}) {
  return (
    <Toggle
      aria-label={`${name} ${formatCount(count)}`}
      pressed={on}
      onPressedChange={() => onToggle(area)}
      className={`${TONE} h-10 gap-2 rounded-control px-4 text-control font-bold max-lg:h-11`}
    >
      <span>{name}</span>
      <b>{groupDigits(count)}</b>
    </Toggle>
  );
}
