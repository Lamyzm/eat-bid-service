/**
 * @module 책임: 도움말에서 고른 글 하나를 카드·목록 링크와 오른쪽 답 칸이 함께 읽게 한다. 글 내용은 서버가 그리고, 여기서는 고른 글만
 * 보이게 하고 고른 카드를 표시하며 누른 뒤 답이 화면 밖이면 답으로 옮긴다.
 */
'use client';

import {
  createContext,
  use,
  useEffect,
  useMemo,
  useState,
  type MouseEvent,
  type ReactNode
} from 'react';

import { atLeastQuery } from '@/shared/lib/breakpoints';

import { useHelpHash } from '../hooks/use-help-hash';

interface Selection {
  readonly selected: string;
  readonly select: (id: string) => void;
}

const SelectionContext = createContext<Selection | null>(null);

function useSelection(): Selection {
  const selection = use(SelectionContext);
  if (selection === null) throw new Error('HelpSelection 밖에서 도움말 글을 고를 수 없다');
  return selection;
}

/**
 * 좁은 폭에서는 답 칸이 카드 아래로 내려가 있어 초점을 답 글로 옮긴다 — 브라우저가 그 글로 스크롤하고 낭독기가 제목부터 읽는다.
 * 넓은 폭에서는 답 칸이 카드 옆에 보이므로 초점을 누른 카드에 두어 키보드로 다른 카드를 바로 견주게 하고, 고른 글 제목은 알림 줄이 읽는다.
 */
function answerBesideCards(): boolean {
  return window.matchMedia(atLeastQuery('lg')).matches;
}

function focusAnswer(id: string): void {
  document.getElementById(id)?.focus();
}

export function HelpSelection({
  titles,
  defaultId,
  children
}: {
  /** 고를 수 있는 글 id와 그 제목이다. 제목은 넓은 폭의 알림 줄이 읽는다. */
  readonly titles: Readonly<Record<string, string>>;
  readonly defaultId: string;
  readonly children: ReactNode;
}) {
  const ids = useMemo(() => Object.keys(titles), [titles]);
  const [hash, setHash] = useHelpHash();
  const [announced, setAnnounced] = useState('');
  const selected = ids.includes(hash) ? hash : defaultId;
  const value = useMemo<Selection>(
    () => ({
      selected,
      select: (id) => {
        setHash(id);
        if (answerBesideCards()) {
          setAnnounced(titles[id] ?? '');
          return;
        }
        // 고른 글이 그려진 다음 틀에서 초점을 옮긴다. 그 전에는 아직 숨겨진 글이라 초점을 받지 못한다.
        window.requestAnimationFrame(() => focusAnswer(id));
      }
    }),
    [selected, setHash, titles]
  );

  // 표지 링크로 들어오면 서버 그림(기본 글)이 주소의 글로 바뀐 뒤 한 번 답을 보인다. 그 뒤의 고르기는 `select`가 옮긴다.
  useEffect(() => {
    const arrived = decodeURIComponent(window.location.hash.slice(1));
    if (ids.includes(arrived) && !answerBesideCards()) {
      window.requestAnimationFrame(() => focusAnswer(arrived));
    }
  }, [ids]);

  return (
    <SelectionContext value={value}>
      {children}
      <p role='status' className='sr-only' aria-live='polite'>
        {announced}
      </p>
    </SelectionContext>
  );
}

/** 글 하나를 고르는 링크다. 새 탭 열기(⌘·Ctrl·가운데 단추)는 브라우저에 맡긴다. */
export function HelpPick({
  id,
  className,
  children
}: {
  readonly id: string;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  const { selected, select } = useSelection();
  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return;
    }
    event.preventDefault();
    select(id);
  }
  return (
    <a
      href={`#${id}`}
      aria-current={selected === id ? 'true' : undefined}
      onClick={onClick}
      className={className}
    >
      {children}
    </a>
  );
}

/** 답 칸의 글 하나다. 고르지 않은 글은 숨긴다. */
export function HelpAnswer({
  id,
  className,
  children
}: {
  readonly id: string;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  const { selected } = useSelection();
  return (
    <div hidden={selected !== id} className={className}>
      {children}
    </div>
  );
}
