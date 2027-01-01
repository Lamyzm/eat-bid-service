import { describe, expect, test } from 'bun:test';

import { answerCheck, LAST_STEP, nextWalk, previousWalk, WALK_START, walkTo } from './install-walk';

describe('설치 단계를 넘기는 순서', () => {
  test('넓은 창은 1번과 2번을 한 장으로 넘긴다', () => {
    expect(nextWalk(WALK_START, 'wide')?.at).toBe(2);
    expect(previousWalk(walkTo(2), 'wide')?.at).toBe(0);
    expect(previousWalk(walkTo(1), 'wide')).toBeNull();
  });

  test('좁은 창은 한 단계씩 넘기고 1번 앞은 휴대폰 안내다', () => {
    expect(nextWalk(walkTo(0), 'narrow')?.at).toBe(1);
    expect(previousWalk(walkTo(2), 'narrow')?.at).toBe(1);
    expect(previousWalk(walkTo(0), 'narrow')).toMatchObject({ at: 0, started: false });
  });

  test('파란 단추가 보이면 마지막 단계로 가고 이전은 그 물음으로 돌아온다', () => {
    const seen = answerCheck(true);
    expect(seen.at).toBe(LAST_STEP);
    expect(previousWalk(seen, 'wide')?.at).toBe(2);
    expect(previousWalk(walkTo(LAST_STEP), 'wide')?.at).toBe(4);
  });

  test('물음으로 되돌아와 한 단계씩 넘기면 마지막 단계의 이전은 5번이다', () => {
    let state = previousWalk(answerCheck(true), 'wide');
    while (state !== null && state.at < LAST_STEP) state = nextWalk(state, 'wide');
    expect(state === null ? null : previousWalk(state, 'wide')?.at).toBe(4);
  });

  test('안 보이면 4번으로 가고 마지막 단계 뒤는 없다', () => {
    expect(answerCheck(false).at).toBe(3);
    expect(nextWalk(walkTo(LAST_STEP), 'narrow')).toBeNull();
  });
});
