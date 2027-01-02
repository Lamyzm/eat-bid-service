/**
 * @module 책임: 펼침판이 서는 화면 틀(`BoardScreen` — 창 하나에 들어가는 높이와 창 크기 규칙)과 판을 나누는 배치 조각(열·줄·칸 자리)을 그린다. 비율과
 * 휴대폰 크기만 받고, 어느 칸이 열렸는지는 모른다 — 펼친 배치는 CSS가 바꾼다(`expand-board.css`).
 */
import type { CSSProperties, ReactNode } from 'react';

import { WindowScale } from './window-scale';

/** 판이 있는 화면의 바깥 틀이다. 화면 머리(제목 줄)가 있으면 판 위에 두고, 판은 창에서 남은 높이를 모두 쓴다. 뼈대(loading)도 이 틀을 쓴다. */
export function BoardScreen({
  header,
  children
}: {
  readonly header?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <WindowScale data-slot='board-screen'>
      {header}
      {children}
    </WindowScale>
  );
}

interface ShareProps {
  /** 형제와 나누는 비율이다. 형제를 지우면 남은 칸이 그 자리를 나눠 갖는다. */
  readonly share: number;
  readonly children: ReactNode;
}

function shareStyle(share: number): CSSProperties {
  return { '--share': share } as CSSProperties;
}

/** 줄들을 위아래로 쌓는 열이다. */
export function BoardColumn({ share, children }: ShareProps) {
  return (
    <div data-slot='board-column' style={shareStyle(share)}>
      {children}
    </div>
  );
}

/** 칸들을 옆으로 놓는 줄이다. */
export function BoardRow({ share, children }: ShareProps) {
  return (
    <div data-slot='board-row' style={shareStyle(share)}>
      {children}
    </div>
  );
}

/**
 * 휴대폰(두 칸 폭)에서의 크기다. 반 폭 한 줄, 전체 폭 한 줄, 전체 폭 두 줄이고, 길이로 주면 전체 폭에 그 높이다. `none`은 휴대폰에 접힌 칸을 두지 않는다.
 * 칸 안의 것은 칸 크기를 물어 놓이므로 높이를 내용에 맡기지 않는다.
 */
export type PhoneSize = 'half' | 'full' | 'tall' | 'none' | `${number}rem`;

/** 높이를 길이로 준 칸은 이름이 `long`이고 그 길이를 변수로 받는다(`expand-board.css`). */
function phoneCell(phone: PhoneSize, share: number) {
  return phone === 'half' || phone === 'full' || phone === 'tall' || phone === 'none'
    ? { 'data-phone': phone, style: shareStyle(share) }
    : {
        'data-phone': 'long',
        style: { ...shareStyle(share), '--phone-height': phone } as CSSProperties
      };
}

/**
 * 칸 하나의 자리다. 자리마다 `BoardTile` 하나만 서므로 `children`이 아니라 `tile`로 받는다 — 판을 조립하는 화면에서 칸 하나가 한 줄이 된다. 휴대폰에서
 * 칸이 화면을 다 덮어도 이 자리는 남아 문서 높이가 바뀌지 않는다.
 */
export function BoardCell({
  share,
  phone = 'half',
  tile
}: {
  readonly share: number;
  readonly phone?: PhoneSize;
  readonly tile: ReactNode;
}) {
  return (
    <div data-slot='board-cell' {...phoneCell(phone, share)}>
      {tile}
    </div>
  );
}

/**
 * 판 맨 위를 가로지르는 낮은 칸의 자리다. 아래 줄과 나누되 글 두세 줄의 높이에서 멈춰(`expand-board.css`), 창이 커져도 아래 칸들이 남은 높이를 갖는다.
 */
export function BoardStrip({
  share,
  phone,
  tile
}: {
  readonly share: number;
  readonly phone: PhoneSize;
  readonly tile: ReactNode;
}) {
  return (
    <div data-slot='board-cell' data-strip {...phoneCell(phone, share)}>
      {tile}
    </div>
  );
}
