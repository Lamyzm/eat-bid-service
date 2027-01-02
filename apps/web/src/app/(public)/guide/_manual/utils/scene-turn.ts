/**
 * @module 책임: 화면에 보이는 움직이는 그림 가운데 지금 하나만 움직이게 차례를 정하는 상태 전이를 소유한다(#1633). 둘이 함께 움직이면 어디를 봐야 할지
 * 모르므로, 하나가 끝나면 다음 그림으로 넘어간다.
 */

export interface SceneTurn {
  /** 차례인 그림의 번호다. 보이는 그림이 없으면 null이다. */
  readonly now: number | null;
  /** 사람이 `멈춤`을 눌렀다. 다시 누를 때까지 어느 그림도 스스로 움직이지 않는다. */
  readonly stopped: boolean;
  /** 대화창이 화면을 덮었다. 닫으면 이어서 움직인다. */
  readonly covered: boolean;
  /** 화면에 보이는 번호다. 작은 번호부터 선다. */
  readonly seen: readonly number[];
  /** 차례가 몇 번 돌았는지다. 보이는 그림이 하나뿐이면 번호가 그대로라, 처음부터 다시 움직일 때를 이 수로 안다. */
  readonly round: number;
  /** 사람이 고른 번호인데 아직 화면에 닿지 않았다. 닿으면 먼저 움직인다. */
  readonly waiting: number | null;
  /** 아직 한 바퀴도 끝나지 않았고 사람이 고르거나 누른 것도 없다. 이때만 늦게 보인 작은 번호가 차례를 앞지른다. */
  readonly fresh: boolean;
}

export type SceneTurnEvent =
  | { readonly type: 'seen'; readonly no: number; readonly seen: boolean }
  | { readonly type: 'ended'; readonly no: number }
  | { readonly type: 'pressed'; readonly no: number }
  /** 번호 목록에서 고르거나 `#5`로 바로 열었다. */
  | { readonly type: 'picked'; readonly no: number }
  | { readonly type: 'covered'; readonly covered: boolean };

/** `play`는 움직이는 중, `hold`는 그 자리에 멈춤, `rest`는 첫 장면으로 쉬는 중이다. */
export type ScenePhase = 'play' | 'hold' | 'rest';

export const FIRST_TURN: SceneTurn = {
  now: null,
  stopped: false,
  covered: false,
  seen: [],
  round: 0,
  waiting: null,
  fresh: true
};

/** 보이는 것 가운데 `after` 다음 번호다. 마지막이면 처음으로 돌아간다. */
function nextOf(seen: readonly number[], after: number): number | null {
  return seen.find((no) => no > after) ?? seen[0] ?? null;
}

export function takeTurn(turn: SceneTurn, event: SceneTurnEvent): SceneTurn {
  switch (event.type) {
    case 'seen': {
      const others = turn.seen.filter((no) => no !== event.no);
      const seen = event.seen ? [...others, event.no].toSorted((a, b) => a - b) : others;
      if (event.seen) {
        const chosen = turn.waiting === event.no;
        const waiting = chosen ? null : turn.waiting;
        if (turn.stopped) return { ...turn, seen, waiting };
        const first = turn.now === null || (turn.fresh && event.no < turn.now);
        return { ...turn, seen, waiting, now: chosen || first ? event.no : turn.now };
      }
      if (turn.now !== event.no) return { ...turn, seen };
      return { ...turn, seen, now: turn.stopped ? null : nextOf(seen, event.no) };
    }
    case 'ended':
      if (turn.now !== event.no) return turn;
      return { ...turn, now: nextOf(turn.seen, event.no), round: turn.round + 1, fresh: false };
    case 'pressed':
      if (turn.now === event.no && !turn.stopped) return { ...turn, stopped: true, fresh: false };
      return { ...turn, stopped: false, now: event.no, fresh: false };
    case 'picked':
      if (!turn.seen.includes(event.no)) return { ...turn, waiting: event.no, fresh: false };
      return { ...turn, waiting: null, now: turn.stopped ? turn.now : event.no, fresh: false };
    case 'covered':
      return { ...turn, covered: event.covered };
  }
}

export function scenePhase(turn: SceneTurn, no: number): ScenePhase {
  if (turn.now !== no) return 'rest';
  return turn.stopped || turn.covered ? 'hold' : 'play';
}
