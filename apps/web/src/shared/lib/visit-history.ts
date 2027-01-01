/** @module 책임: 브라우저의 방문 기록에 묻고 되돌아간다. 판을 열며 쌓은 한 칸을 닫을 때 지우는 화면들이 함께 쓰며, 무엇을 열었는지는 모른다. */
import type { ElapsedMilliseconds } from '@eatbid/domain';

import { historyBackWait } from './time-policy';

const POP_STATE_WAIT: ElapsedMilliseconds = historyBackWait.popState;

/** TypeScript 5.9의 DOM 타입에 Navigation API가 아직 없어 쓰는 만큼만 적는다. */
interface NavigationWindow {
  readonly navigation?: {
    readonly currentEntry: { readonly index: number } | null;
    readonly entries: () => readonly {
      readonly url: string | null;
      readonly sameDocument: boolean;
    }[];
  };
}

/**
 * 앞선 방문 기록의 주소다. 가까운 것부터 선다. 다른 사이트에서 왔거나 이 기능이 없는 브라우저면 비어 있다 — 그때 닫기는 주소만 비운다. 같은 주소여도 새로 받아야 하는
 * 화면이 나오면 거기서 멈춘다. 그 기록으로 돌아가면 화면을 통째로 다시 받아 보던 자리와 초점을 잃는다.
 */
export function urlsBehind(): readonly (string | null)[] {
  const { navigation } = window as NavigationWindow;
  const index = navigation?.currentEntry?.index ?? 0;
  const behind = (navigation?.entries() ?? []).slice(0, index).toReversed();
  const far = behind.findIndex(({ sameDocument }) => !sameDocument);
  return (far === -1 ? behind : behind.slice(0, far)).map(({ url }) => url);
}

/** 바로 앞 방문 기록의 주소다. */
export const urlBehind = (): string | null | undefined => urlsBehind()[0];

/** 뒤로 가기가 끝나기를 기다린다. 사건이 오지 않아도 한도가 지나면 넘어간다 — 닫기가 멈춰 서지 않게. */
export function historyBack(steps = 1): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      window.clearTimeout(timer);
      window.removeEventListener('popstate', done);
      resolve();
    };
    const timer = window.setTimeout(done, POP_STATE_WAIT);
    window.addEventListener('popstate', done);
    window.history.go(-steps);
  });
}
