import { describe, expect, it } from 'bun:test';

import { FIRST_TURN, scenePhase, takeTurn, type SceneTurnEvent } from './scene-turn';

const after = (...events: readonly SceneTurnEvent[]) => events.reduce(takeTurn, FIRST_TURN);
const seen = (no: number): SceneTurnEvent => ({ type: 'seen', no, seen: true });
const gone = (no: number): SceneTurnEvent => ({ type: 'seen', no, seen: false });
const ended = (no: number): SceneTurnEvent => ({ type: 'ended', no });
const pressed = (no: number): SceneTurnEvent => ({ type: 'pressed', no });
const picked = (no: number): SceneTurnEvent => ({ type: 'picked', no });

describe('움직이는 그림의 차례', () => {
  it('둘이 함께 보여도 하나만 움직이고 끝나면 다음으로 넘어간다', () => {
    const first = after(seen(1), seen(2));
    expect([scenePhase(first, 1), scenePhase(first, 2)]).toEqual(['play', 'rest']);
    const second = takeTurn(first, ended(1));
    expect([scenePhase(second, 1), scenePhase(second, 2)]).toEqual(['rest', 'play']);
    expect(takeTurn(second, ended(2)).now).toBe(1);
  });

  it('처음 열 때는 어느 그림이 먼저 보였다고 알려 와도 앞 번호부터 움직인다', () => {
    expect(after(seen(2), seen(1)).now).toBe(1);
  });

  it('한 번 움직인 뒤나 번호를 고른 뒤에는 위로 올려 앞 번호가 보여도 움직이던 그림을 이어 간다', () => {
    expect(after(seen(3), ended(3), seen(2)).now).toBe(3);
    expect(after(picked(4), seen(4), seen(3)).now).toBe(4);
    expect(after(seen(3), pressed(3), pressed(3), seen(2)).now).toBe(3);
  });

  it('보이는 그림이 하나뿐이면 번호는 그대로이고 바퀴 수만 늘어 처음부터 다시 움직인다', () => {
    const before = after(seen(3));
    const next = takeTurn(before, ended(3));
    expect(next.now).toBe(3);
    expect(next.round).toBe(before.round + 1);
  });

  it('움직이던 그림이 화면 밖으로 나가면 보이는 그림이 이어받고, 아무것도 없으면 쉰다', () => {
    expect(after(seen(1), seen(2), gone(1)).now).toBe(2);
    expect(after(seen(1), gone(1)).now).toBeNull();
  });

  it('멈춤을 누르면 그 자리에 서고 다른 그림으로 내려가도 스스로 움직이지 않는다', () => {
    const held = after(seen(1), pressed(1));
    expect(scenePhase(held, 1)).toBe('hold');
    const below = [seen(3), gone(1)].reduce(takeTurn, held);
    expect(scenePhase(below, 3)).toBe('rest');
  });

  it('재생을 누르면 그 그림이 움직이고 전에 누른 멈춤은 풀린다', () => {
    const turn = after(seen(1), seen(2), pressed(1), pressed(2));
    expect([scenePhase(turn, 1), scenePhase(turn, 2)]).toEqual(['rest', 'play']);
  });

  it('고른 번호는 옆 그림이 먼저 보여도 화면에 닿는 대로 먼저 움직인다', () => {
    const arrived = after(picked(4), seen(3), seen(4));
    expect([scenePhase(arrived, 3), scenePhase(arrived, 4)]).toEqual(['rest', 'play']);
    expect(after(seen(3), seen(4), picked(4)).now).toBe(4);
    expect(after(picked(4), seen(4), seen(3), ended(4)).now).toBe(3);
  });

  it('멈춘 동안에는 번호를 골라도 스스로 움직이지 않는다', () => {
    const turn = after(seen(1), pressed(1), picked(4), seen(4));
    expect([scenePhase(turn, 1), scenePhase(turn, 4)]).toEqual(['hold', 'rest']);
  });

  it('대화창이 덮은 동안은 멈추고 닫으면 이어서 움직인다', () => {
    const covered = after(seen(1), { type: 'covered', covered: true });
    expect(scenePhase(covered, 1)).toBe('hold');
    expect(scenePhase(takeTurn(covered, { type: 'covered', covered: false }), 1)).toBe('play');
  });

  it('차례가 아닌 그림의 끝 알림은 차례를 바꾸지 않는다', () => {
    const turn = after(seen(1), seen(2));
    expect(takeTurn(turn, ended(2))).toBe(turn);
  });
});
