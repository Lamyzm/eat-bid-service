/**
 * @module 책임: 도움말에서 지금 고른 화면을 주소의 `#` 이름 하나로 읽고 바꾼다. 확장과 사이트 화면이 `/help#<이름>`으로 열고, 링크를 누르면 같은
 * 주소로 바꿔 뒤로 가기와 링크 복사가 고른 글을 그대로 가리키게 한다.
 */
import { useCallback, useSyncExternalStore } from 'react';

// `history.pushState`는 `hashchange`를 일으키지 않아서, 링크를 누른 것을 구독자에게 알리는 이벤트를 따로 쏜다.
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

/** 공용 틀의 `본문으로 건너뛰기`가 거는 이름이다. 화면을 고르는 이름이 아니라서 읽던 글을 그대로 둔다. */
const SKIP_TARGET = 'main-content';
let lastName = '';

export function readHelpHash(): string {
  const name = window.location.hash.slice(1);
  if (name === SKIP_TARGET) return lastName;
  try {
    lastName = decodeURIComponent(name);
  } catch {
    // `%`가 잘린 주소다. 모르는 이름으로 두면 첫 화면이 열린다.
    lastName = name;
  }
  return lastName;
}

// 서버는 주소의 `#` 뒤를 받지 못한다. 모른다고 두면 브라우저가 붙기 전까지 CSS(`:target`)가 주소의 화면을 고른다.
function readServerHash(): null {
  return null;
}

export function useHelpHash(): readonly [string | null, (id: string) => void] {
  const hash = useSyncExternalStore<string | null>(subscribe, readHelpHash, readServerHash);
  const select = useCallback((id: string) => {
    // 보고 있는 글을 다시 눌렀을 때 같은 기록을 쌓으면 뒤로 가기 한 번이 아무것도 바꾸지 않는다.
    if (window.location.hash !== `#${id}`) {
      // 주소를 `location.hash`로 바꾸면 브라우저가 글로 스크롤을 옮긴다. 스크롤은 고른 쪽(`HelpSelection`)이 정하려고 pushState를 쓴다.
      window.history.pushState(null, '', `#${id}`);
    }
    window.dispatchEvent(new Event(SELECT_EVENT));
  }, []);
  return [hash, select] as const;
}
