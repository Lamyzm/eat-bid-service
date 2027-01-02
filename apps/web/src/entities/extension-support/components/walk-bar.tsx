/**
 * @module 책임: 설치 단계를 옮기는 막대를 그린다 — 넓은 창은 아래 한 줄에 이전·번호·다음, 좁은 창은 위에 번호·아래에 단추 둘 — 과 3번의 물음
 * 단추 한 쌍. 어디로 갈 수 있는지는 `install-walk` 계산이 정한다(#1596).
 */
'use client';

import type { ReactNode } from 'react';

import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';

import { INSTALL_STEPS } from '../utils/install-steps';
import {
  answerCheck,
  CHECK_STEP,
  LAST_STEP,
  nextWalk,
  previousWalk,
  walkTo,
  type InstallWalkState
} from '../utils/install-walk';

export interface WalkMoveProps {
  readonly state: InstallWalkState;
  readonly move: (next: InstallWalkState | null) => void;
}

interface Stop {
  readonly at: number;
  readonly label: string;
}

const NARROW_STOPS: readonly Stop[] = INSTALL_STEPS.map((_, at) => ({ at, label: `${at + 1}` }));
/** 넓은 창은 1번과 2번을 한 장에 보인다. */
const WIDE_STOPS: readonly Stop[] = [{ at: 0, label: '1, 2' }, ...NARROW_STOPS.slice(CHECK_STEP)];

function StopList({
  stops,
  current,
  move
}: {
  readonly stops: readonly Stop[];
  readonly current: number;
  readonly move: WalkMoveProps['move'];
}) {
  return (
    <ol data-slot='walk-stops'>
      {stops.map(({ at, label }) => (
        <li key={at}>
          <Button
            variant='ghost'
            data-slot='walk-stop'
            aria-label={`${label}번`}
            aria-current={at === current ? 'step' : undefined}
            onClick={() => move(walkTo(at))}
          >
            {label}
          </Button>
        </li>
      ))}
    </ol>
  );
}

/**
 * 3번의 물음이다. 넓은 창은 사진 옆, 좁은 창은 아래 막대에 선다. `다음`으로 온 사람의 초점은 이 묶음이 받는다 — 답 단추에 바로 두면 엔터를 두 번
 * 누른 사람이 읽기 전에 답하게 된다.
 */
export function CheckAnswers({ move }: Pick<WalkMoveProps, 'move'>) {
  return (
    <div
      data-slot='walk-answers'
      role='group'
      aria-label='파란 e 단추가 보이는지 고르기'
      tabIndex={-1}
    >
      <Button data-slot='guide-button' data-look='plain' onClick={() => move(answerCheck(false))}>
        안 보여요
      </Button>
      <Button data-slot='guide-button' data-look='blue' onClick={() => move(answerCheck(true))}>
        보여요
      </Button>
    </div>
  );
}

export function WideWalkBar({
  state,
  move,
  back,
  done
}: WalkMoveProps & {
  /** 첫 장에서 이전 자리에 둘 것이다. */
  readonly back?: ReactNode;
  /** 마지막 단계에서 다음 자리에 둘 것이다. */
  readonly done: ReactNode;
}) {
  const previous = previousWalk(state, 'wide');
  const next = state.at === CHECK_STEP ? null : nextWalk(state, 'wide');
  return (
    <nav aria-label='설치 단계' data-slot='wide-walk-bar'>
      <div>
        {previous === null ? (
          back
        ) : (
          <Button data-slot='guide-button' data-look='white' onClick={() => move(previous)}>
            <Icons.chevronLeft aria-hidden='true' />
            이전
          </Button>
        )}
      </div>
      <StopList stops={WIDE_STOPS} current={state.at < CHECK_STEP ? 0 : state.at} move={move} />
      <div>
        {state.at === LAST_STEP ? done : null}
        {next === null ? null : (
          <Button data-slot='guide-button' data-look='ink' onClick={() => move(next)}>
            다음
            <Icons.chevronRight aria-hidden='true' />
          </Button>
        )}
      </div>
    </nav>
  );
}

export function NarrowWalkStops({ state, move }: WalkMoveProps) {
  return (
    <nav aria-label='설치 단계' data-slot='narrow-walk-stops'>
      <StopList stops={NARROW_STOPS} current={state.at} move={move} />
    </nav>
  );
}

export function NarrowWalkBar({
  state,
  move,
  done
}: WalkMoveProps & {
  /** 마지막 단계에서 다음 자리에 둘 것이다. */
  readonly done: ReactNode;
}) {
  if (state.at === CHECK_STEP)
    return (
      <div data-slot='narrow-walk-bar'>
        <CheckAnswers move={move} />
      </div>
    );
  return (
    <div data-slot='narrow-walk-bar'>
      <Button
        data-slot='guide-button'
        data-look='white'
        data-first={state.at === 0 ? '' : undefined}
        onClick={() => move(previousWalk(state, 'narrow'))}
      >
        이전
      </Button>
      {state.at === LAST_STEP ? (
        done
      ) : (
        <Button
          data-slot='guide-button'
          data-look='ink'
          onClick={() => move(nextWalk(state, 'narrow'))}
        >
          다음
        </Button>
      )}
    </div>
  );
}
