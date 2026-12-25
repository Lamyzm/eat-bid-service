/** @module 책임: 무대 아래의 재생 줄이다. 재생과 멈춤이 한 단추이고, 단계 이름을 누르면 그 단계의 끝 장면으로 간다. 글이 바뀌어도 단추와 단계의 자리는 그대로다. */
'use client';

import { useLayoutEffect, useRef, type ReactNode, type Ref } from 'react';

import { DARK_BUTTON } from '@/app/(workspace)/openings/_components/dark-button';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';

import { usePlayState, type PlayState } from '../hooks/use-play-state';
import { usePlayer } from '../hooks/use-player';
import type { Player } from '../utils/player';
import { stageProgress, type ReplayStage } from '../utils/timeline';

/** 아주 짧은 단계도 이름이 들어갈 만큼은 넓다. */
const LEAST_SHARE = 1_400;

const FACES: Record<PlayState, { readonly label: string; readonly icon: ReactNode }> = {
  playing: { label: '멈추기', icon: <Icons.pause aria-hidden className='fill-current' /> },
  ended: { label: '처음부터 보기', icon: <Icons.replay aria-hidden className='-scale-x-100' /> },
  paused: { label: '이어서 보기', icon: <Icons.play aria-hidden className='fill-current' /> }
};

export function ReplayControls({
  player,
  playButton
}: {
  /** 명단을 받기 전에는 null이다. */
  readonly player: Player | null;
  readonly playButton: Ref<HTMLButtonElement>;
}) {
  return (
    <div className='flex h-full items-center gap-5'>
      <PlayButton ref={playButton} player={player} />
      {player === null ? null : <Stages player={player} />}
    </div>
  );
}

function PlayButton({
  ref,
  player
}: {
  readonly ref: Ref<HTMLButtonElement>;
  readonly player: Player | null;
}) {
  const { label, icon } = FACES[usePlayState(player)];
  return (
    <Button
      ref={ref}
      // 명단을 기다리는 동안에도 초점을 받아 둔다. 받고 나면 바로 Space로 재생한다.
      focusableWhenDisabled
      disabled={player === null}
      className={cn(DARK_BUTTON, 'w-40 rounded-cta px-0 text-control')}
      onClick={() => player?.toggle()}
    >
      {icon}
      {label}
    </Button>
  );
}

const stageOf = ({ stage }: Player) => stage;

function Stages({ player }: { readonly player: Player }) {
  const current = usePlayer(player, stageOf);
  return (
    <ol className='flex min-w-0 flex-1 gap-2'>
      {player.timeline.stages.map((stage) => (
        <li
          key={stage.name}
          className='min-w-0 basis-0'
          style={{ flexGrow: Math.max(LEAST_SHARE, stage.end - stage.start) }}
        >
          <Button
            variant='ghost'
            interaction='quiet'
            disabled={!stage.reachable}
            aria-current={stage === current ? 'step' : undefined}
            className='h-11 w-full flex-col items-stretch gap-1.75 rounded-chip px-0 text-left text-control leading-5 font-semibold text-ink-2 hover:bg-transparent hover:text-ink-1 disabled:opacity-100 aria-[current=step]:font-extrabold aria-[current=step]:text-ink-1'
            onClick={() => player.seek(stage)}
          >
            <StageBar player={player} stage={stage} />
            {stage.label}
          </Button>
        </li>
      ))}
    </ol>
  );
}

/** 막대를 제 너비보다 조금 더 밀어 둔다. 딱 맞추면 시작하기 전에도 왼쪽 끝에 1px이 남는다. */
const LEAVES = 101;

/** 막대는 장마다 자란다. React를 거치지 않고 자리만 옮긴다. */
function StageBar({ player, stage }: { readonly player: Player; readonly stage: ReplayStage }) {
  const bar = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const draw = () => {
      if (bar.current !== null)
        bar.current.style.translate = `${(stageProgress(stage, player.time) - 1) * LEAVES}%`;
    };
    draw();
    return player.subscribe(draw);
  }, [player, stage]);
  return (
    <span className='h-1.5 overflow-hidden rounded-full bg-line'>
      <span ref={bar} className='block size-full rounded-full bg-ink-1' />
    </span>
  );
}
