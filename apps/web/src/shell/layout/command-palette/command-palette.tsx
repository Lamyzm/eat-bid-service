/** @module 책임: navigation·theme·등록 action을 키보드 검색 가능한 명령 UI로 조합한다. */
'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Route } from 'next';
import { useTheme } from 'next-themes';
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut
} from '@/shared/ui/command';
import { useGuardedPush } from '../leave-guard';
import { adminNavGroups, type NavGroup } from '../nav-config';
import {
  CommandPaletteContext,
  type CommandPaletteAction,
  type CommandPaletteController
} from './context';
import { createThemeActions } from './theme-actions';

export type { CommandPaletteAction } from './context';

export function createNavigationActions(
  groups: readonly NavGroup[],
  navigate: (url: Route) => void
): CommandPaletteAction[] {
  return groups.flatMap((group) =>
    group.items.map((item) => ({
      id: `navigation:${item.url}`,
      label: item.title,
      description: `${item.title} 화면으로 가기`,
      group: group.label,
      keywords: [group.label, item.title],
      shortcut: item.shortcut,
      onSelect: () => navigate(item.url)
    }))
  );
}

function groupActions(actions: CommandPaletteAction[]) {
  const groups = new Map<string, CommandPaletteAction[]>();
  for (const action of actions) {
    const entries = groups.get(action.group) ?? [];
    entries.push(action);
    groups.set(action.group, entries);
  }
  return groups;
}

export function CommandPaletteRoot({
  actions,
  children
}: {
  actions: CommandPaletteAction[];
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  const openPalette = useCallback(() => {
    returnFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setOpen(true);
  }, []);

  const closePalette = useCallback((after?: () => void) => {
    setOpen(false);
    const returnTarget = returnFocusRef.current;
    queueMicrotask(() => {
      returnTarget?.focus();
      after?.();
    });
  }, []);

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (nextOpen) openPalette();
      else closePalette();
    },
    [closePalette, openPalette]
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'k' || (!event.metaKey && !event.ctrlKey)) return;
      event.preventDefault();
      if (open) closePalette();
      else openPalette();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [closePalette, open, openPalette]);

  const controller = useMemo<CommandPaletteController>(() => ({ openPalette }), [openPalette]);
  const groupedActions = useMemo(() => groupActions(actions), [actions]);

  return (
    <CommandPaletteContext.Provider value={controller}>
      {children}
      <CommandDialog
        open={open}
        onOpenChange={handleOpenChange}
        title='명령 검색'
        description='화면 이동과 화면 모드 명령을 찾아요.'
      >
        <Command label='명령 검색어'>
          <CommandInput aria-label='명령 검색어' placeholder='명령 찾기…' autoFocus />
          <CommandList>
            <CommandEmpty>맞는 명령이 없어요.</CommandEmpty>
            {[...groupedActions].map(([group, groupEntries]) => (
              <CommandGroup key={group} heading={group}>
                {groupEntries.map((action) => (
                  <CommandItem
                    key={action.id}
                    value={action.label}
                    keywords={action.keywords}
                    // 고른 일이 창을 열면 그 창은 지금 초점을 기억했다 돌려준다. 사라질 검색 칸이 아니라 적던 칸을 기억하게 한다.
                    onSelect={() => closePalette(action.onSelect)}
                  >
                    <span className='flex min-w-0 flex-col'>
                      <span>{action.label}</span>
                      {action.description ? (
                        <span className='truncate text-xs text-muted-foreground'>
                          {action.description}
                        </span>
                      ) : null}
                    </span>
                    {action.shortcut?.length ? (
                      <CommandShortcut>{action.shortcut.join(' ')}</CommandShortcut>
                    ) : null}
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </CommandDialog>
    </CommandPaletteContext.Provider>
  );
}

/** 운영 틀만 쓴다 — 업무 틀은 머리 찾기 칸이 Ctrl K를 받는다(#938). 이동 묶음은 운영 메뉴와 사장님 화면(#475)이다. */
export default function CommandPalette({
  children,
  groups = adminNavGroups
}: {
  children: React.ReactNode;
  groups?: readonly NavGroup[];
}) {
  const push = useGuardedPush();
  const { theme, setTheme } = useTheme();
  const actions = useMemo(
    () => [...createNavigationActions(groups, push), ...createThemeActions({ theme, setTheme })],
    [groups, push, setTheme, theme]
  );

  return <CommandPaletteRoot actions={actions}>{children}</CommandPaletteRoot>;
}
