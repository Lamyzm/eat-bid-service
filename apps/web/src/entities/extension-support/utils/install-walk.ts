/**
 * @module 책임: 설치 단계를 한 장씩 넘기는 순서를 정한다 — 넓은 창은 1번과 2번을 한 장에 보이고, 파란 단추가 이미 보인 사람은 4번과
 * 5번을 건너뛴다(#1596).
 */
import { INSTALL_STEPS } from './install-steps';

/** `wide`는 1번과 2번을 나란히 보이는 넓은 창이고 `narrow`는 한 단계씩 보이는 좁은 창이다. */
export type WalkLayout = 'wide' | 'narrow';

export interface InstallWalkState {
  /** 지금 단계(0부터)다. */
  readonly at: number;
  /** 휴대폰의 `확장 설치는 PC에서 해요` 안내를 넘겨 사진을 보고 있는지다. */
  readonly started: boolean;
  /** 3번에서 `보여요`를 눌러 4번과 5번을 건너뛰었는지다. 이전을 눌렀을 때 돌아갈 자리를 정한다. */
  readonly skipped: boolean;
}

/** 파란 단추가 보이는지 묻는 단계다. */
export const CHECK_STEP = 2;
export const LAST_STEP = INSTALL_STEPS.length - 1;

export const WALK_START: InstallWalkState = { at: 0, started: false, skipped: false };

/** 단계 번호를 눌러 옮긴다. */
export function walkTo(at: number): InstallWalkState {
  return { at, started: true, skipped: false };
}

/** 3번의 물음에 답한다. 보이면 고정할 일이 없으므로 마지막 단계로 간다. */
export function answerCheck(seen: boolean): InstallWalkState {
  return seen
    ? { at: LAST_STEP, started: true, skipped: true }
    : { at: CHECK_STEP + 1, started: true, skipped: false };
}

/** 앞 단계다. 갈 곳이 없으면 null이다. 좁은 창의 1번에서는 안내로 돌아간다. */
export function previousWalk(state: InstallWalkState, layout: WalkLayout): InstallWalkState | null {
  if (state.at === LAST_STEP && state.skipped) return { ...state, at: CHECK_STEP };
  if (layout === 'wide') {
    if (state.at < CHECK_STEP) return null;
    return { ...state, at: state.at === CHECK_STEP ? 0 : state.at - 1 };
  }
  return state.at === 0 ? { ...state, started: false } : { ...state, at: state.at - 1 };
}

/** 다음 단계다. 마지막이면 null이다. */
export function nextWalk(state: InstallWalkState, layout: WalkLayout): InstallWalkState | null {
  if (state.at === LAST_STEP) return null;
  return {
    started: true,
    // 물음으로 되돌아와 다시 넘기는 것이면 4번과 5번을 거친다.
    skipped: false,
    at: layout === 'wide' && state.at < CHECK_STEP ? CHECK_STEP : state.at + 1
  };
}
