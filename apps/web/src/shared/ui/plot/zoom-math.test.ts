import { describe, expect, test } from 'bun:test';

import { clampDomain, isPinch, panBy, type WheelInput, wheelIntent, zoomAround } from './zoom-math';

const wheel = (input: Partial<WheelInput>): WheelInput => ({
  ctrlKey: false,
  deltaMode: 0,
  deltaX: 0,
  deltaY: 0,
  ...input
});

const bounds = { full: [-0.5, 1.5] as const, minSpan: 0.05 };

describe('가로 확대 셈', () => {
  test('범위는 전체 안에 갇히고 가장 좁은 폭 아래로 줄지 않는다', () => {
    expect(clampDomain([-1, 0], bounds)).toEqual([-0.5, 0.5]);
    expect(clampDomain([0.1, 0.11], bounds)[1] - clampDomain([0.1, 0.11], bounds)[0]).toBeCloseTo(
      0.05
    );
    expect(clampDomain([-2, 3], bounds)).toEqual([-0.5, 1.5]);
  });

  test('한 자리를 가운데 두고 좁히면 그 자리는 제자리에 남는다', () => {
    const next = zoomAround([0, 1], bounds, 0.25, 0.5);
    expect(next[0]).toBeCloseTo(0.125);
    expect(next[1]).toBeCloseTo(0.625);
  });

  test('옆으로 옮기면 폭을 지킨 채 끝에서 멈춘다', () => {
    expect(panBy([0, 1], bounds, 0.1)).toEqual([0.1, 1.1]);
    expect(panBy([0, 1], bounds, 1)).toEqual([0.5, 1.5]);
  });
});

describe('휠 가르기', () => {
  test('마우스 Ctrl+휠은 브라우저 글자 키우기에 돌려준다', () => {
    expect(wheelIntent(wheel({ ctrlKey: true, deltaY: 100 }), 800)).toBeNull();
    expect(wheelIntent(wheel({ ctrlKey: true, deltaY: -120 }), 800)).toBeNull();
    // 줄 단위 휠(Firefox 옛 설정)도 마우스다.
    expect(wheelIntent(wheel({ ctrlKey: true, deltaMode: 1, deltaY: 3 }), 800)).toBeNull();
  });

  test('작은 소수 값의 Ctrl+휠은 트랙패드 핀치라 확대한다', () => {
    expect(isPinch(wheel({ ctrlKey: true, deltaY: -2.75 }))).toBe(true);
    const intent = wheelIntent(wheel({ ctrlKey: true, deltaY: -2.75 }), 800);
    expect(intent?.kind).toBe('zoom');
    expect(intent?.kind === 'zoom' && intent.factor < 1).toBe(true);
  });

  test('브라우저 300% 확대에서 마우스 Ctrl+휠 한 칸(33.33)은 핀치가 아니라 글자 키우기에 돌려준다', () => {
    const notch = wheel({ ctrlKey: true, deltaY: 100 / 3 });
    expect(isPinch(notch)).toBe(true);
    expect(isPinch(notch, 3)).toBe(false);
    expect(wheelIntent(notch, 800, 3)).toBeNull();
    // 고밀도 화면의 핀치는 작은 소수라 그대로 핀치다.
    expect(isPinch(wheel({ ctrlKey: true, deltaY: -2.5 }), 2)).toBe(true);
  });

  test('그냥 휠은 위로 굴리면 좁히고 아래로 굴리면 넓힌다', () => {
    const up = wheelIntent(wheel({ deltaY: -100 }), 800);
    const down = wheelIntent(wheel({ deltaY: 100 }), 800);
    expect(up?.kind === 'zoom' && up.factor < 1).toBe(true);
    expect(down?.kind === 'zoom' && down.factor > 1).toBe(true);
  });

  test('가로로 더 크게 민 트랙패드 사건은 그림 폭에 비례해 옮긴다', () => {
    expect(wheelIntent(wheel({ deltaX: 80, deltaY: 5 }), 800)).toEqual({
      kind: 'pan',
      fraction: 0.1
    });
  });
});
