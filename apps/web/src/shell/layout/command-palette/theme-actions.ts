/** @module 책임: 라이트·다크 모드 전환을 실행 가능한 명령 action으로 바꾼다. 색 테마는 하나뿐이라 고르는 명령이 없다(#240). */
import type { CommandPaletteAction } from './context';

interface CreateThemeActionsInput {
  theme: string | undefined;
  setTheme: (theme: string) => void;
}

export function createThemeActions({
  theme,
  setTheme
}: CreateThemeActionsInput): CommandPaletteAction[] {
  return [
    {
      id: 'toggle-theme-mode',
      label: '화면 모드 바꾸기',
      group: '화면 모드',
      shortcut: ['d', 'd'],
      onSelect: () => setTheme(theme === 'light' ? 'dark' : 'light')
    },
    {
      id: 'set-light-theme',
      label: '라이트 모드',
      group: '화면 모드',
      onSelect: () => setTheme('light')
    },
    {
      id: 'set-dark-theme',
      label: '다크 모드',
      group: '화면 모드',
      onSelect: () => setTheme('dark')
    }
  ];
}
