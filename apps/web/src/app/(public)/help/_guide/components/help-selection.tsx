/**
 * @module 책임: 도움말에서 고른 글 하나를 카드·목록 링크와 오른쪽 답 칸이 함께 읽게 한다. 글 내용은 서버가 그리고, 여기서는 고른 글만
 * 보이게 하고 고른 카드를 표시하며 누른 뒤 답이 화면 밖이면 답으로 옮긴다.
 */
'use client';

import { createContext, use, useEffect, useMemo, type MouseEvent, type ReactNode } from 'react';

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
 * 고른 글로 초점을 옮긴다. 브라우저는 초점 받은 글이 화면 밖일 때만(좁은 폭에서 카드 아래로 내려간 답) 그 글로 스크롤하므로, 넓은 폭에서
 * 위에 붙은 답 칸은 카드를 누를 때마다 화면이 튀지 않는다.
 */
function revealAnswer(id: string): void {
  document.getElementById(id)?.focus();
}

export function HelpSelection({
  ids,
  defaultId,
  children
}: {
  readonly ids: readonly string[];
  readonly defaultId: string;
  readonly children: ReactNode;
}) {
  const [hash, setHash] = useHelpHash();
  const selected = ids.includes(hash) ? hash : defaultId;
  const value = useMemo<Selection>(
    () => ({
      selected,
      select: (id) => {
        setHash(id);
        // 고른 글이 그려진 다음 틀에서 위치를 잰다. 그 전에는 아직 숨겨진 글이라 자리가 0이다.
        window.requestAnimationFrame(() => revealAnswer(id));
      }
    }),
    [selected, setHash]
  );

  // 표지 링크로 들어오면 서버 그림(기본 글)이 주소의 글로 바뀐 뒤 한 번 답을 보인다. 그 뒤의 고르기는 `select`가 옮긴다.
  useEffect(() => {
    const arrived = decodeURIComponent(window.location.hash.slice(1));
    if (ids.includes(arrived)) window.requestAnimationFrame(() => revealAnswer(arrived));
  }, [ids]);

  return <SelectionContext value={value}>{children}</SelectionContext>;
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
