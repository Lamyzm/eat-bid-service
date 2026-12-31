/**
 * @module 책임: 누른 자리에 다른 단추가 들어선 뒤 두 번 누르기가 끝날 때까지 온 누름을 버린다(#1600).
 *
 * 표의 칸을 두 번 누르면 둘째 누름이 막 열린 창의 `넣기`에 떨어져 모르는 고객이 저장된다. 창이 열릴 때뿐 아니라 고객을 넣어 목록이 밀릴 때,
 * 확인 창이 뜨거나 닫힐 때도 같은 일이 생긴다. 앞 명령이 끝나기 전의 누름은 `useSingleMutation`이 버린다.
 */
'use client';

import { useState, type MouseEvent } from 'react';

/** Windows가 두 번 누르기로 보는 기본 간격이다. */
export const doubleClickMs = 500;

export interface ClickGuard {
  readonly start: () => void;
  /** 버릴 누름인지 언제 눌렸는지로 가린다. 처리한 때로 보면 그리느라 늦어진 둘째 누름을 놓친다. */
  readonly covers: (event: Pick<Event, 'timeStamp'>) => boolean;
  readonly swallow: (event: MouseEvent) => void;
}

function createClickGuard(): ClickGuard {
  let until = 0;
  const covers: ClickGuard['covers'] = (event) => event.timeStamp < until;
  return {
    start: () => {
      until = performance.now() + doubleClickMs;
    },
    covers,
    swallow: (event) => {
      // 키보드로 누른 단추는 `detail`이 0이다. 초점은 사람이 옮기므로 엉뚱한 단추에 떨어지지 않는다.
      if (event.detail === 0 || !covers(event)) return;
      event.preventDefault();
      event.stopPropagation();
    }
  };
}

export function useClickGuard(): ClickGuard {
  const [guard] = useState(createClickGuard);
  return guard;
}
