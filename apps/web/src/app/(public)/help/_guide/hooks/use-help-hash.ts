/**
 * @module 책임: 도움말에서 지금 고른 글을 주소의 `#anchor` 하나로 읽고 바꾼다. 확장·웹 표지가 `/help#<anchor>`로 열고, 카드를 누르면 같은
 * 주소로 바꿔 뒤로 가기와 링크 복사가 고른 글을 그대로 가리키게 한다.
 */
import { useCallback, useSyncExternalStore } from 'react';

// `history.pushState`는 `hashchange`를 일으키지 않아서, 카드를 누른 것을 구독자에게 알리는 이벤트를 따로 쏜다.
const SELECT_EVENT = 'eatbid:help-select';

function subscribe(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  window.addEventListener('popstate', onChange);
  window.addEventListener(SELECT_EVENT, onChange);
  return () => {
    window.removeEventListener('hashchange', onChange);
    window.removeEventListener('popstate', onChange);
    window.removeEventListener(SELECT_EVENT, onChange);
  };
}

function readHash(): string {
  return decodeURIComponent(window.location.hash.slice(1));
}

// 서버는 주소의 `#` 뒤를 받지 못한다. 서버 그림은 기본 글로 그리고, 브라우저가 붙은 뒤 주소의 글로 바꾼다.
function readServerHash(): string {
  return '';
}

export function useHelpHash(): readonly [string, (id: string) => void] {
  const hash = useSyncExternalStore(subscribe, readHash, readServerHash);
  const select = useCallback((id: string) => {
    // 주소를 `location.hash`로 바꾸면 브라우저가 글로 스크롤을 옮긴다. 스크롤은 고른 쪽(`HelpSelection`)이 정하려고 pushState를 쓴다.
    window.history.pushState(null, '', `#${id}`);
    window.dispatchEvent(new Event(SELECT_EVENT));
  }, []);
  return [hash, select] as const;
}
