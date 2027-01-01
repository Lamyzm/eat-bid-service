/**
 * @module 책임: 자리 표 위의 도구 줄을 그린다 — 지역 이름 찾기, 시도 단추, `빈 지역도 보기`, 지금 보는 범위에서 고객이 있는 지역 수(#1600).
 */
'use client';

import { useId } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { Icons } from '@/shared/ui/icons';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { Switch } from '@/shared/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group';

import type { SeatView, SidoOption } from '../utils/present-seats';

const EVERY_SIDO = 'all';

interface BoardToolsProps {
  readonly sidos: readonly SidoOption[];
  readonly view: SeatView;
  readonly onView: (next: Partial<SeatView>) => void;
  readonly occupiedCount: number;
}

export function BoardTools({ sidos, view, onView, occupiedCount }: BoardToolsProps) {
  const emptyId = useId();
  // 줄이 바뀌는 폭을 이 줄의 폭으로 정해 둔다. 뼈대가 같은 폭에서 같은 줄 수를 잡는다.
  return (
    <div className='@container/tools'>
      <div className='flex flex-wrap items-center gap-x-4 gap-y-3'>
        <div className='relative w-full @2xl/tools:w-64'>
          <Icons.search
            aria-hidden
            className='pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-ink-3'
          />
          <Input
            type='search'
            value={view.q}
            // 고른 시도에 없는 이름을 적으면 없는 지역으로 읽힌다. 찾기는 늘 모든 시도에서 시작한다.
            onChange={(event) => onView({ q: event.target.value, sidoId: null })}
            placeholder='지역 이름 찾기'
            aria-label='지역 이름 찾기'
            autoComplete='off'
            spellCheck={false}
            className='h-11 ps-11 text-control'
          />
        </div>
        <div className='flex h-11 items-center gap-2.5'>
          <Switch
            id={emptyId}
            checked={view.showEmpty}
            onCheckedChange={(showEmpty) => onView({ showEmpty })}
          />
          <Label
            htmlFor={emptyId}
            className='flex h-11 cursor-pointer items-center text-control font-semibold'
          >
            빈 지역도 보기
          </Label>
        </div>
        <p className='ms-auto text-label text-ink-2 tabular-nums' role='status'>
          고객이 있는 지역 {formatCount(occupiedCount, '곳')}
        </p>
        {/* 열여덟 칸이라 찾기 칸 옆에 다 서지 않는다. 다음 줄에 한 줄이나 두 줄로 서고, 휴대폰에서는 한 줄을 옆으로 넘긴다. */}
        <div className='w-full'>
          <div className='-mx-4 -my-1 overflow-x-auto px-4 py-1'>
            <ToggleGroup
              aria-label='시도'
              value={[view.sidoId ?? EVERY_SIDO]}
              // 켜진 단추를 다시 누르면 빈 배열이 온다. 그때는 모든 시도로 돌아간다. 적어 둔 이름은 비운다. 그 시도에 없는 이름이면 표가 빈다.
              onValueChange={([next]) =>
                onView({ q: '', sidoId: next === undefined || next === EVERY_SIDO ? null : next })
              }
              className='gap-1 @lg/tools:w-full @lg/tools:flex-wrap'
            >
              <SidoItem id={EVERY_SIDO} name='전체' />
              {sidos.map((sido) => (
                <SidoItem key={sido.id} id={sido.id} name={sido.name} />
              ))}
            </ToggleGroup>
          </div>
        </div>
      </div>
    </div>
  );
}

function SidoItem({ id, name }: SidoOption) {
  return (
    <ToggleGroupItem
      value={id}
      className='pressable h-10 rounded-control bg-panel px-3 text-label font-semibold text-ink-2 hover:bg-press hover:text-ink-1 aria-pressed:bg-brand aria-pressed:text-on-brand'
    >
      {name}
    </ToggleGroupItem>
  );
}
