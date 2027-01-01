/**
 * @module 책임: 도움말에서 지금 보이는 화면 하나(첫 화면·설치 안내·글)와 첫 화면에서 펼친 묶음을 떨어진 링크들이 함께 고르고 읽게 한다. 내용은
 * 서버가 모두 그려 두고, 여기서는 고른 것만 보이게 하며 고른 뒤 초점과 스크롤을 그리로 옮긴다(#1596).
 */
'use client';

import {
  createContext,
  use,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type MouseEvent,
  type ReactNode
} from 'react';

import { readHelpHash, useHelpHash } from '../hooks/use-help-hash';
import { useHelpLink } from '../hooks/use-help-link';
import {
  HELP_HOME_ID,
  helpPlaceOf,
  type HelpPlace,
  type HelpPlaceNames
} from '../utils/help-place';
import { opensHere } from '../utils/opens-here';

import './help-selection.css';

interface Selection {
  /** 브라우저가 붙기 전에는 주소를 몰라 `null`이다. */
  readonly place: HelpPlace | null;
  readonly select: (id: string) => void;
  /** 이 이름을 링크로 몇 번 골랐는지다. 다시 고를 때마다 처음 모습으로 돌릴 부품이 `key`로 쓴다. */
  readonly picksOf: (id: string) => number;
}

const SelectionContext = createContext<Selection | null>(null);

export function useHelpSelection(): Selection {
  const selection = use(SelectionContext);
  if (selection === null) throw new Error('HelpSelection 밖에서 도움말 화면을 고를 수 없다');
  return selection;
}

/** 새로 보인 것에 초점을 두면 낭독기가 제목부터 읽고, 키보드는 그 안의 링크로 이어 간다. */
function focusShown(id: string): HTMLElement | null {
  const shown = document.getElementById(id);
  shown?.focus({ preventScroll: true });
  return shown;
}

/** 첫 화면으로 돌아오면 떠날 때 누른 링크로 간다. 글을 읽고 온 사람이 목록을 처음부터 다시 지나지 않게 한다. */
function focusReturned(id: string, left: string) {
  const links = document.getElementById(id)?.querySelectorAll<HTMLElement>('a[href]') ?? [];
  const pressed = [...links].find(
    (link) => link.getAttribute('href') === `#${left}` && link.getClientRects().length > 0
  );
  if (pressed === undefined) focusShown(id);
  else pressed.focus({ preventScroll: true });
}

export function HelpSelection({
  names,
  children
}: {
  readonly names: HelpPlaceNames;
  readonly children: ReactNode;
}) {
  const [hash, setHash] = useHelpHash();
  const [picks, setPicks] = useState<Readonly<Record<string, number>>>({});
  const place = useMemo(() => (hash === null ? null : helpPlaceOf(hash, names)), [hash, names]);
  /** 지금 보고 있는 이름이다. 뒤로 가기 이벤트가 올 때는 주소가 이미 바뀌어 있어 떠난 자리를 따로 적어 둔다. */
  const seen = useRef('');

  const value = useMemo<Selection>(
    () => ({
      place,
      picksOf: (id) => picks[id] ?? 0,
      select: (id) => {
        setPicks((before) => ({ ...before, [id]: (before[id] ?? 0) + 1 }));
        const next = helpPlaceOf(id, names);
        const sameScreen = next.screen === place?.screen;
        // 보고 있는 것을 다시 눌렀을 때 기록을 쌓으면 뒤로 가기 한 번이 아무것도 바꾸지 않는다.
        if (!sameScreen || next.group !== place?.group) {
          setHash(id);
          seen.current = id;
        }
        // 고른 것이 그려진 다음 틀에서 옮긴다. 그 전에는 아직 숨어 있어 초점을 받지 못한다.
        window.requestAnimationFrame(() => {
          const shown = focusShown(id);
          // 첫 화면에서 누른 묶음은 그 자리에서 펼쳐진다. 글에서 묶음으로 가면 화면이 바뀌므로 그 묶음까지 옮긴다.
          if (next.group === null || !sameScreen) shown?.scrollIntoView({ block: 'start' });
        });
      }
    }),
    [place, picks, setHash, names]
  );

  useHelpLink(() => value.select(HELP_HOME_ID));

  // 뒤로 가기는 브라우저가 스크롤을 되돌린다. 여기서는 숨은 화면에 남은 초점만 보이는 화면으로 옮긴다.
  useEffect(() => {
    seen.current = readHelpHash();
    function onPopState() {
      const left = seen.current;
      seen.current = readHelpHash();
      // `본문으로 건너뛰기`는 화면을 바꾸지 않는다. 초점은 브라우저가 옮긴 자리에 둔다.
      if (seen.current === left) return;
      window.requestAnimationFrame(() => {
        const { screen, group } = helpPlaceOf(readHelpHash(), names);
        if (screen === HELP_HOME_ID) focusReturned(group ?? screen, left);
        else focusShown(screen);
      });
    }
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [names]);

  return (
    <SelectionContext value={value}>
      <div data-slot='help-selection' data-hydrated={place === null ? undefined : ''}>
        {children}
      </div>
    </SelectionContext>
  );
}

/** 화면이나 묶음 하나를 고르는 링크다. 새 탭 열기(⌘·Ctrl·가운데 단추)는 브라우저에 맡긴다. */
export function HelpPick({
  to,
  children,
  ...props
}: { readonly to: string } & Omit<ComponentProps<'a'>, 'href' | 'onClick'>) {
  const { select } = useHelpSelection();
  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    if (!opensHere(event)) return;
    event.preventDefault();
    select(to);
  }
  return (
    <a {...props} href={`#${to}`} onClick={onClick}>
      {children}
    </a>
  );
}

/** 한 번에 하나만 보이는 화면이다. `first`는 주소에 이름이 없을 때 보이는 화면이다. */
export function HelpScreen({
  id,
  labelledBy,
  first = false,
  children
}: {
  readonly id: string;
  readonly labelledBy: string;
  readonly first?: boolean;
  readonly children: ReactNode;
}) {
  const { place } = useHelpSelection();
  return (
    <section
      id={id}
      data-slot='help-screen'
      data-first={first ? '' : undefined}
      data-on={place?.screen === id ? '' : undefined}
      aria-labelledby={labelledBy}
      tabIndex={-1}
      // 첫 그림 전에 `shared/lib/named-view.ts`가 이 칸에 표지를 단다.
      data-named-view=''
      suppressHydrationWarning
    >
      {children}
    </section>
  );
}

/** 첫 화면의 찾기 칸 아래 한 자리에 번갈아 서는 목록이다. 묶음 이름이 없으면 묶음을 고르는 목록이다. */
export function HelpShelf({
  id,
  label,
  children
}: {
  readonly id?: string;
  readonly label: string;
  readonly children: ReactNode;
}) {
  const { place } = useHelpSelection();
  const on = place !== null && place.group === (id ?? null);
  return (
    <div
      id={id}
      data-slot='help-shelf'
      data-first={id === undefined ? '' : undefined}
      data-on={on ? '' : undefined}
      role='group'
      aria-label={label}
      tabIndex={id === undefined ? undefined : -1}
      // 이름이 있는 묶음에는 첫 그림 전에 `shared/lib/named-view.ts`가 표지를 단다.
      data-named-view={id === undefined ? undefined : ''}
      suppressHydrationWarning={id !== undefined}
    >
      {children}
    </div>
  );
}
