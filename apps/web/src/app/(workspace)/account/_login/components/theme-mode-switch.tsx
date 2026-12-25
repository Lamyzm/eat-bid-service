/** @module 책임: 화면 모드를 밝게·어둡게 가운데 하나로 고르는 단추 둘을 그린다. */
'use client';

import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group';

import { useThemeMode, type ThemeMode } from '../hooks/use-theme-mode';

const MODES: readonly { readonly mode: ThemeMode; readonly label: string }[] = [
  { mode: 'light', label: '라이트 모드' },
  { mode: 'dark', label: '다크 모드' }
];

export function ThemeModeSwitch() {
  const { mode, setMode } = useThemeMode();
  return (
    <ToggleGroup
      aria-label='화면 모드'
      spacing={1}
      className='rounded-cta bg-press p-1'
      value={mode === null ? [] : [mode]}
      // 켜진 것을 다시 누르면 빈 배열이 온다. 모드는 늘 하나라 무시한다.
      onValueChange={([next]) => {
        if (next === 'light' || next === 'dark') setMode(next);
      }}
    >
      {MODES.map(({ mode: value, label }) => (
        <ToggleGroupItem
          key={value}
          value={value}
          className='h-10 rounded-control px-3.5 text-label font-semibold text-ink-2 aria-pressed:bg-panel aria-pressed:font-bold aria-pressed:text-ink-1'
        >
          {label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
