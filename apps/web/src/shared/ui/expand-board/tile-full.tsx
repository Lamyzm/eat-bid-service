/**
 * @module 책임: 펼친 칸의 두 자리 — 칸 색 위의 왼쪽 설명(`TileSide`)과 흰 바탕의 오른쪽 자료 판(`TileSheet`) — 를 그린다. 펼친 내용은 이 둘을 나란히
 * 돌려준다. 자료 판만 안에서 스크롤해 문서 높이는 바뀌지 않는다.
 */
import { useId, type ReactNode } from 'react';

/**
 * 왼쪽 설명이다. 제목은 칸이 그리므로 숫자와 그림부터 쓴다. `description`은 제목 바로 아래 한 줄(무엇을 누르면 되는지, 어디서 셌는지)이고, `narrow`면 자료
 * 판이 넓어진다(표·지도처럼 자료가 주인공일 때).
 */
export function TileSide({
  description,
  narrow = false,
  children
}: {
  readonly description?: ReactNode;
  readonly narrow?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <div data-slot='tile-side' data-narrow={narrow || undefined}>
      {description === undefined ? null : <div data-slot='tile-side-note'>{description}</div>}
      {children}
    </div>
  );
}

/** 오른쪽 자료 판이다. 머리(제목·보조 글)는 그대로 있고 아래 자료만 스크롤한다. */
export function TileSheet({
  title,
  description,
  children
}: {
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly children: ReactNode;
}) {
  const titleId = useId();
  return (
    <div data-slot='tile-sheet'>
      <div data-slot='tile-sheet-head'>
        <h3 id={titleId}>{title}</h3>
        {description === undefined ? null : <div>{description}</div>}
      </div>
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- 안에 누를 것이 없는 자료도 키보드로 내려 볼 수 있어야 한다. 지원 하한 Chrome은 스크롤 영역에 저절로 초점을 주지 않는다. */}
      <div data-slot='tile-sheet-scroll' role='region' aria-labelledby={titleId} tabIndex={0}>
        {children}
      </div>
    </div>
  );
}
