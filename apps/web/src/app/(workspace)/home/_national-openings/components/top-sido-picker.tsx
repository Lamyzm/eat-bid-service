/** @module 책임: 이름표를 붙일 자리가 없는 작은 지도 옆에서 많은 시도 다섯과 고른 시도를 누르는 목록으로 그린다. 지도에서 서울처럼 작은 시도는 손가락으로 누르기 어렵다. */
'use client';

import { useState } from 'react';

import { groupDigits } from '@/shared/lib/number-format';
import { FlowText } from '@/shared/ui/flow-number';
import { PickedMark, useMarkTrail } from '@/shared/ui/picked-mark';
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group';

import { topSidos, type SidoCount } from '../utils/present-openings';

export function TopSidoPicker({
  sidos,
  picked,
  onPick
}: {
  readonly sidos: readonly SidoCount[];
  readonly picked: string | null;
  /** 이미 고른 시도를 다시 누르면 `null`이다. */
  readonly onPick: (sido: string | null) => void;
}) {
  // 다섯 밖의 시도는 고르기를 풀어도 다른 시도를 고를 때까지 끝줄에 남는다. 바로 빼면 방금 누른 단추가 사라져 초점을 잃고, 두 번 누르면 엉뚱한 시도가 골라진다.
  const mark = useMarkTrail();
  const [lastPicked, setLastPicked] = useState(picked);
  if (picked !== null && picked !== lastPicked) setLastPicked(picked);
  return (
    <ToggleGroup
      orientation='vertical'
      aria-label='지역 목록'
      className='w-full gap-0'
      value={picked === null ? [] : [picked]}
      onValueChange={([next]) => onPick(next ?? null)}
    >
      {topSidos(sidos, lastPicked).map(({ id, name, count }) => (
        <ToggleGroupItem
          key={id}
          value={id}
          // 줄 사이의 틈은 32px 안에서 낸다. 틈을 줄 밖에 두면 낮은 휴대폰에서 다섯 줄이 아래 글에 닿는다.
          className='pressable relative isolate aria-pressed:z-1 w-full cursor-pointer justify-between gap-3 rounded-chip border-y border-transparent bg-tile-line/60 bg-clip-padding px-2 text-label font-semibold text-tile-ink tabular-nums hover:bg-tile-line hover:text-tile-ink focus-visible:border-transparent focus-visible:ring-2 focus-visible:ring-brand aria-pressed:bg-tile-line/60 aria-pressed:text-tile-ground'
        >
          {id === picked ? (
            <PickedMark trail={mark} className='-z-1 rounded-chip bg-tile-ink' />
          ) : null}
          <span className='truncate'>{name}</span>
          <span className='font-extrabold'>
            <FlowText>{groupDigits(count)}</FlowText>
            <span className='sr-only'>건</span>
          </span>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
