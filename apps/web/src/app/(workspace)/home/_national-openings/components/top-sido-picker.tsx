/** @module 책임: 이름표를 붙일 자리가 없는 작은 지도 옆에서 많은 시도 다섯과 고른 시도를 누르는 목록으로 그린다. 지도에서 서울처럼 작은 시도는 손가락으로 누르기 어렵다. */
'use client';

import { groupDigits } from '@/shared/lib/number-format';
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
  return (
    <ToggleGroup
      orientation='vertical'
      aria-label='공고가 많은 지역'
      className='w-full gap-0.5'
      value={picked === null ? [] : [picked]}
      onValueChange={([next]) => onPick(next ?? null)}
    >
      {topSidos(sidos, picked).map(({ id, name, count }, place) => (
        <ToggleGroupItem
          // oxlint-disable-next-line react/no-array-index-key -- 고르기를 풀면 끝줄이 다른 시도로 바뀐다. 시도로 key를 두면 방금 누른 단추가 사라져 초점을 잃는다.
          key={place}
          value={id}
          className='pressable w-full cursor-pointer justify-between gap-3 rounded-chip bg-tile-line/60 px-2 text-label font-semibold text-tile-ink tabular-nums hover:bg-tile-line hover:text-tile-ink focus-visible:ring-2 focus-visible:ring-brand aria-pressed:bg-tile-ink aria-pressed:text-tile-ground'
        >
          <span className='truncate'>{name}</span>
          <span className='font-extrabold'>
            {groupDigits(count)}
            <span className='sr-only'>건</span>
          </span>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
