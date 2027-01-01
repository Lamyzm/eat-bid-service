/** @module 책임: 펼친 명단의 왼쪽 — 명단 띠, 큰 돋보기, 배율 — 을 그리고 끌기와 방향키를 보는 곳으로 바꾼다. */
'use client';

import { useId, useRef, type KeyboardEvent } from 'react';

import { RadioGroup, RadioGroupChip } from '@/shared/ui/radio-group';
import { Slider } from '@/shared/ui/slider';

import {
  BoardPlot,
  type PlotBox
} from '@/app/(workspace)/auctions/[auctionId]/_components/board-plot';
import { ratePercent, rateOf, type Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { beamDomain, beamView } from '../utils/beam';
import { grownLens, lensView, type LensWindow } from '../utils/lens';
import type { Spot } from '../utils/spots';
import { lensDrag, stageOf, STRIP_Y, ZOOMS } from '../utils/stage';
import { Beam } from './beam';
import { Lens } from './lens';

/** 펼친 유리에는 여러 업체의 이름이 서므로 접힌 칸보다 늦게, 덜 키운다. */
const LENS_PLAIN = 210;
const LENS_GROW = 1.6;

const KEY_STEP: Readonly<Record<string, number>> = {
  ArrowRight: 1,
  ArrowUp: 1,
  ArrowLeft: -1,
  ArrowDown: -1
};

/** 화면 읽기 프로그램이 읽는 값이다. 명단에 적힌 %와 같은 글이어야 해서 `Intl`의 반올림을 쓰지 않는다. 넷째 자리까지는 끌기가 남긴 소수 끝을 턴다. */
function spokenCenter(center: number): string {
  return ratePercent(rateOf(center.toFixed(4)));
}

interface Drag {
  readonly x: number;
  readonly center: number;
}

export function LensStage({
  spots,
  floor,
  floorRate,
  look,
  onMove,
  onZoom
}: {
  readonly spots: readonly Spot[];
  readonly floor: Rate | null;
  readonly floorRate: number;
  readonly look: LensWindow;
  readonly onMove: (center: number) => void;
  readonly onZoom: (span: number) => void;
}) {
  const label = useId();
  const box = useRef<PlotBox | null>(null);
  const drag = useRef<Drag | null>(null);
  const [low, high] = beamDomain(floorRate, floor);
  const { center, span } = look;

  const release = () => {
    drag.current = null;
  };
  const byKey = (event: KeyboardEvent) => {
    const step = KEY_STEP[event.key];
    if (step === undefined) return;
    // 막대의 한 걸음은 끌기에 맞춘 0.001%p라 방향키로는 움직임이 안 보인다. 보이는 폭의 5분의 1씩 옮긴다.
    event.preventDefault();
    event.stopPropagation();
    onMove(center + (step * span) / 5);
  };

  return (
    <div className='relative flex min-h-0 flex-1 flex-col gap-2'>
      <span id={label} className='sr-only'>
        돋보기 위치
      </span>
      {/* 띠 위에 투명한 막대를 덮는다. 끌기, 방향키, 읽어 주는 값은 공식 Slider가 맡고 그림은 아래 SVG가 맡는다. */}
      <Slider
        aria-labelledby={label}
        value={[center]}
        min={low}
        max={high}
        step={0.001}
        getAriaValueText={() => spokenCenter(center)}
        onValueChange={(next) => onMove(typeof next === 'number' ? next : (next[0] ?? center))}
        onKeyDownCapture={byKey}
        className='absolute inset-x-1.5 top-0 z-10 h-16 w-auto cursor-grab rounded-control *:h-full *:opacity-0 has-focus-visible:outline-2 has-focus-visible:outline-tile-ink data-horizontal:w-auto'
      />
      <BoardPlot
        label='명단 띠와 돋보기'
        svgProps={{
          onPointerDown: (event) => {
            drag.current = { x: event.clientX, center };
            event.currentTarget.setPointerCapture(event.pointerId);
          },
          onPointerMove: (event) => {
            const held = drag.current;
            if (held === null || box.current === null) return;
            const { width, height, unit } = box.current;
            const moved = (event.clientX - held.x) / unit;
            onMove(lensDrag(stageOf(width, height), span, held.center, moved));
          },
          onPointerUp: release,
          onPointerCancel: release,
          className: 'cursor-grab touch-none select-none'
        }}
      >
        {(next) => {
          box.current = next;
          return (
            <Drawing {...next} spots={spots} floor={floor} floorRate={floorRate} look={look} />
          );
        }}
      </BoardPlot>
      <RadioGroup
        aria-label='돋보기 배율'
        value={span}
        onValueChange={(next) => onZoom(Number(next))}
        // 휴대폰은 높이가 모자라 배율을 유리 오른쪽에 세운다. 유리 자리는 stageOf가 비킨다.
        className='flex w-auto shrink-0 justify-center gap-1.5 max-md:absolute max-md:right-0 max-md:-bottom-3 max-md:flex-col max-md:gap-1'
      >
        {ZOOMS.map((zoom) => (
          <RadioGroupChip
            key={zoom.span}
            value={zoom.span}
            className='h-11 max-md:h-10.5 bg-transparent px-4 text-label font-bold text-tile-ink inset-ring inset-ring-tile-line hover:bg-transparent hover:inset-ring-tile-ink data-checked:bg-tile-ink data-checked:text-tile-ground focus-visible:ring-tile-ink'
          >
            {zoom.label}
          </RadioGroupChip>
        ))}
      </RadioGroup>
    </div>
  );
}

function Drawing({
  width,
  height,
  spots,
  floor,
  floorRate,
  look
}: PlotBox & {
  readonly spots: readonly Spot[];
  readonly floor: Rate | null;
  readonly floorRate: number;
  readonly look: LensWindow;
}) {
  const { from, to, place } = stageOf(width, height);
  const [low, high] = beamDomain(floorRate, floor);
  const xOf = (value: number) => from + ((value - low) / (high - low)) * (to - from);
  const left = xOf(look.center - look.span / 2);
  const right = xOf(look.center + look.span / 2);
  const middle = (left + right) / 2;
  const grab = Math.max(18, right - left);
  const { cx, cy, radius } = place;
  const shoulder = radius * 0.72;
  const glass = grownLens(place, LENS_PLAIN, LENS_GROW);
  return (
    <>
      {/* 띠의 어느 자리를 유리가 키워 보이는지 잇는다. */}
      <path
        d={`M${left} 52L${cx - shoulder} ${cy - shoulder}H${cx + shoulder}L${right} 52z`}
        className='fill-tile-ink'
        opacity={0.14}
      />
      <Beam
        view={beamView({ from, to, y: STRIP_Y, radius: 3.4, floorRate, floor, spots })}
        y={STRIP_Y}
        floor={floor}
        left
      />
      <rect
        x={middle - grab / 2}
        y={8}
        width={grab}
        height={52}
        rx={9}
        className='fill-transparent stroke-plot-won'
        strokeWidth={3}
      />
      <Lens {...glass} view={lensView({ place: glass.place, window: look, spots, floor })} />
    </>
  );
}
