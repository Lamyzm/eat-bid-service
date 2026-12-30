/** @module 책임: 지금 화면 모드(밝게·어둡게)와 바꾸기를 준다. 서버와 첫 그림은 고른 모드를 모르므로 그동안은 null이다. */
'use client';

import { useTheme } from 'next-themes';
import { useSyncExternalStore } from 'react';

export type ThemeMode = 'light' | 'dark';

const subscribe = () => () => {};

export function useThemeMode() {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  );
  const mode: ThemeMode | null = mounted ? (resolvedTheme === 'dark' ? 'dark' : 'light') : null;
  return { mode, setMode: (next: ThemeMode) => setTheme(next) };
}
