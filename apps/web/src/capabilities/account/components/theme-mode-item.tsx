/**
 * @module 책임: 내 계정 메뉴 안에서 화면 모드(밝게·어둡게)를 바꾸는 한 줄을 그린다. 업무 화면의 가운데 명령 창을 걷으며 그 창에만 있던 화면 모드
 * 바꾸기를 여기로 옮겼다(#938·#1019).
 */
'use client';

import { useTheme } from 'next-themes';

import { DropdownMenuItem } from '@/shared/ui/dropdown-menu';
import { Icons } from '@/shared/ui/icons';

/** 지금 모드의 반대쪽을 이름으로 말한다 — 누르면 무엇이 되는지가 줄 이름이다. 모드를 아직 모르면(첫 그리기) 어둡게 쪽을 보인다. */
export function ThemeModeItem() {
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === 'dark';
  return (
    <DropdownMenuItem onClick={() => setTheme(dark ? 'light' : 'dark')}>
      {dark ? <Icons.sun aria-hidden /> : <Icons.moon aria-hidden />}
      {dark ? '라이트 모드로 바꾸기' : '다크 모드로 바꾸기'}
    </DropdownMenuItem>
  );
}
