/**
 * @module 책임: 펼친 칸의 틀(`TileFull`)과 그 안의 두 자리 — 칸 색 위의 왼쪽 설명(`TileSide`)과 흰 바탕의 오른쪽 자료 판(`TileSheet`) — 를 그린다.
 * 자료 판만 안에서 스크롤해 문서 높이는 바뀌지 않는다.
 */
import { useId, type ReactNode } from 'react';

/**
 * 펼친 내용의 맨 바깥이다. 바로 아래에 `TileSide`와 `TileSheet`를 하나씩 둔다. 칸을 스스로 채우므로 이 틀을 무엇으로 감싸도 배치가 같다. `narrow`면 설명이
 * 좁아지고 자료 판이 넓어진다(표·지도처럼 자료가 주인공일 때).
 */
export function TileFull({
  narrow = false,
  children
}: {
  readonly narrow?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <div data-slot='tile-full' data-narrow={narrow || undefined}>
      {children}
    </div>
  );
}

/**
 * 왼쪽 설명이다. 제목은 칸이 그리므로 숫자와 그림부터 쓴다. `description`은 제목 바로 아래 한 줄(무엇을 누르면 되는지, 어디서 셌는지)이다. 접힌 칸에서
 * 말줄임한 이름(`TileNumber size='name'`)은 여기서 줄을 바꿔 다 보인다.
 */
export function TileSide({
  description,
  children
}: {
  readonly description?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <div data-slot='tile-side'>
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
