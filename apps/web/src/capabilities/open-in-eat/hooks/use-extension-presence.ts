/**
 * @module 책임: 이 브라우저에 확장이 있는지를 페이지에서 하나만 기억해 단추들에 준다. 단추가 몇 개든 물음은 한 번이고, 창이나 탭으로 돌아올 때마다 다시 묻는다. 그래서
 * 스토어에서 확장을 더하고 돌아오면 새로고침 없이 단추가 바뀐다(#1438). 서버에는 보내지 않는다.
 */
'use client';

import { useSyncExternalStore } from 'react';

import {
  askExtension,
  type ExtensionAnswer,
  type ExtensionPresence
} from '../utils/site-extension';

let seen: ExtensionPresence = 'asking';
let lastAsked = 0;
const listeners = new Set<() => void>();

/** 다시 묻고 답을 기억한다. 늦게 온 앞 물음의 답이 새 답을 덮지 않게 차례를 센다. */
export async function lookForExtension(): Promise<ExtensionAnswer> {
  lastAsked += 1;
  const turn = lastAsked;
  const answer = await askExtension();
  if (turn === lastAsked && answer !== seen) {
    seen = answer;
    for (const listener of listeners) listener();
  }
  return answer;
}

const lookAgain = () => {
  if (document.visibilityState === 'visible') void lookForExtension();
};

export function watchExtension(listener: () => void): () => void {
  if (listeners.size === 0) {
    // 스토어를 다른 탭에서 보고 오면 `visibilitychange`만, 다른 창에서 보고 오면 `focus`만 온다.
    window.addEventListener('focus', lookAgain);
    document.addEventListener('visibilitychange', lookAgain);
    void lookForExtension();
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    window.removeEventListener('focus', lookAgain);
    document.removeEventListener('visibilitychange', lookAgain);
  };
}

export function seenExtension(): ExtensionPresence {
  return seen;
}

const beforeHydration = (): ExtensionPresence => 'asking';

export function useExtensionPresence(): ExtensionPresence {
  return useSyncExternalStore(watchExtension, seenExtension, beforeHydration);
}
