import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { cleanup, renderHook } from '@testing-library/react';

import { useCloseOnBack } from './use-close-on-back';

const before = window.location.href;
let closed = 0;

function board(open: boolean) {
  return renderHook(() =>
    useCloseOnBack('open', open, () => {
      closed += 1;
    })
  );
}

/** 브라우저가 뒤로 간 뒤의 모습이다. 주소가 먼저 바뀌고 사건이 온다. */
function backTo(address: string) {
  window.history.replaceState(null, '', address);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

describe('뒤로 가면 판 닫기(use-close-on-back)', () => {
  beforeEach(() => {
    closed = 0;
    window.history.replaceState(null, '', '/home?open=clock');
  });
  afterEach(() => {
    cleanup();
    window.history.replaceState(null, '', before);
  });

  test('뒤로 가서 주소의 값이 사라지면 닫는다', () => {
    board(true);
    backTo('/home?days=30');
    expect(closed).toBe(1);
  });

  test('주소에 값이 남아 있으면 닫지 않는다', () => {
    board(true);
    backTo('/home?open=rank');
    expect(closed).toBe(0);
  });

  test('다른 화면으로 돌아가면 그 화면의 주소를 건드리지 않는다', () => {
    board(true);
    backTo('/results');
    expect(closed).toBe(0);
  });

  test('닫혀 있거나 화면에서 떨어진 판은 듣지 않는다', () => {
    board(false);
    backTo('/home');
    window.history.replaceState(null, '', '/home?open=clock');
    board(true).unmount();
    backTo('/home');
    expect(closed).toBe(0);
  });
});
