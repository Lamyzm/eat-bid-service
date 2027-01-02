/** @module 책임: 크롬 창 전체(탭, 주소줄, 화면, 옆 패널)를 그린다(#1713). 창 전체가 늘 보여야 누를 곳이 어디쯤인지 안다. */
import type { ReactNode } from 'react';

import { Icons } from '@/shared/ui/icons';

import { ExtensionIcon } from './picture-parts';
import './picture-window.css';

const PUZZLE =
  'M9.2 5.2a2 2 0 1 1 4 0H17a1.3 1.3 0 0 1 1.3 1.3v3.3a2 2 0 1 1 0 4V18a1.3 1.3 0 0 1-1.3 1.3H6A1.3 1.3 0 0 1 4.7 18v-3.6a2.1 2.1 0 0 0 0-4.2V6.5A1.3 1.3 0 0 1 6 5.2z';

export function PuzzleIcon() {
  return (
    <svg viewBox='0 0 24 24' data-slot='picture-tool'>
      <path d={PUZZLE} />
    </svg>
  );
}

export function PictureWindow({
  tab,
  address,
  mark = <ExtensionIcon />,
  puzzle = <PuzzleIcon />,
  over,
  panel,
  children
}: {
  readonly tab: string;
  readonly address: string;
  /** 주소줄의 확장 아이콘 자리다. 아직 없는 모습이면 null이다. */
  readonly mark?: ReactNode;
  readonly puzzle?: ReactNode;
  /** 화면 위에 뜨는 창이다. */
  readonly over?: ReactNode;
  readonly panel?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <>
      <div data-slot='picture-tabs'>
        <span>{tab}</span>
        <Icons.minus />
        <Icons.close />
      </div>
      <div data-slot='picture-bar'>
        <Icons.arrowLeft />
        <span data-slot='picture-address'>{address}</span>
        {mark}
        {puzzle}
      </div>
      <div data-slot='picture-body'>
        <div data-slot='picture-page'>{children}</div>
        {panel}
        {over}
      </div>
    </>
  );
}
