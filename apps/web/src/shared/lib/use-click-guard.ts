/**
 * @module 책임: 누른 자리에 다른 단추가 들어선 뒤 두 번 누르기가 끝날 때까지 온 누름과, 누르고 있는 Enter가 되풀이하는 누름을 버린다(#1600).
 *
 * 자리 표의 칸을 두 번 누르면 둘째 누름이 막 열린 창의 `넣기`에 떨어져 모르는 고객이 저장된다. 창이 열릴 때뿐 아니라 고객을 넣어 목록이 밀릴 때,
 * 확인 창이 뜨거나 닫힐 때도 같은 일이 생긴다. 사업장 삭제도 같아서, 확인 창을 연 두 번 누르기가 그 창의 `삭제`까지 누르면 안 된다(#1683). 키보드도 같다. 창이 열리고 닫힐 때 초점이 저절로 옮겨 가 다음 Enter가 다른 단추에 떨어진다.
 * 앞 명령이 끝나기 전의 누름은 `useSingleMutation`이 버린다.
 */
'use client';

import { useState, type KeyboardEvent, type MouseEvent } from 'react';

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
      if (!covers(event)) return;
      event.preventDefault();
      event.stopPropagation();
    }
  };
}

export function useClickGuard(): ClickGuard {
  const [guard] = useState(createClickGuard);
  return guard;
}

/** Enter를 누르고 있으면 브라우저가 단추를 되풀이해 누른다. 한 번 누른 것으로 센다. 두 번 누르기 시간이 지난 뒤에도 이어지므로 따로 버린다. */
export function dropHeldEnter(event: KeyboardEvent): void {
  if (event.repeat && event.key === 'Enter') event.preventDefault();
}
