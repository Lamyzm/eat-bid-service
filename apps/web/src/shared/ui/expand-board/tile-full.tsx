/**
 * @module 책임: 펼친 칸의 틀(`TileFull`)과 그 안의 두 자리 — 칸 색 위의 왼쪽 설명(`TileSide`)과 흰 바탕의 오른쪽 자료 판(`TileSheet`) — 를 그린다.
 * 자료 판만 안에서 스크롤해 문서 높이는 바뀌지 않는다.
 */
'use client';

import { useId, useState, type ReactNode } from 'react';

/**
 * 펼친 내용의 맨 바깥이다. 바로 아래에 `TileSide`와 `TileSheet`를 하나씩 둔다. 칸을 스스로 채우므로 이 틀을 무엇으로 감싸도 배치가 같다. 두 자리의
 * 비율은 받는 동안의 뼈대도 알아야 해서 칸이 정한다(`BoardTile wideSheet`).
 */
export function TileFull({ children }: { readonly children: ReactNode }) {
  return <div data-slot='tile-full'>{children}</div>;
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

/**
 * 오른쪽 자료 판이다. 머리(제목·보조 글)는 그대로 있고 아래 자료만 스크롤한다. `resetKey`(고른 날·시간대·방식)가 바뀌면 자료만 새로 세워 맨 위부터
 * 보이고, 머리는 남아 숫자가 이어서 굴러간다.
 */
export function TileSheet({
  lead,
  title,
  link,
  description,
  resetKey,
  children
}: {
  /** 제목보다 위에 서는 단추 줄(판 전체를 바꾸는 묶음 고르기)이다. `✕` 자리만큼 오른쪽을 비운다. */
  readonly lead?: ReactNode;
  readonly title: ReactNode;
  /** 제목 오른쪽에 붙는 링크 하나다. 제목이 길면 제목을 줄이고 링크는 남긴다. */
  readonly link?: ReactNode;
  readonly description?: ReactNode;
  readonly resetKey?: string | number;
  readonly children: ReactNode;
}) {
  const titleId = useId();
  const [firstKey] = useState(resetKey);
  const [isRenewed, setRenewed] = useState(false);
  if (!isRenewed && resetKey !== firstKey) setRenewed(true);
  return (
    <div data-slot='tile-sheet'>
      {lead === undefined ? null : <div data-slot='tile-sheet-lead'>{lead}</div>}
      <div data-slot='tile-sheet-head'>
        <h3 id={titleId}>{title}</h3>
        {link === undefined ? null : <span data-slot='tile-sheet-link'>{link}</span>}
        {description === undefined ? null : <div>{description}</div>}
      </div>
      <div
        key={resetKey}
        data-slot='tile-sheet-scroll'
        data-renewed={isRenewed || undefined}
        role='region'
        aria-labelledby={titleId}
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- 안에 누를 것이 없는 자료도 키보드로 내려 볼 수 있어야 한다. 지원 하한 Chrome은 스크롤 영역에 저절로 초점을 주지 않는다.
        tabIndex={0}
      >
        {children}
      </div>
    </div>
  );
}
